#!/usr/bin/env python3

from __future__ import annotations

import argparse
import csv
import html
import json
import re
import subprocess
import unicodedata
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path


NS = {"x": "http://www.w3.org/1999/xhtml"}

# Extent of a table header around its "TT" cell, in PDF points.
HEADER_ABOVE = 48
HEADER_BELOW = 50
# Lines inside a cell are ~16pt apart; a larger vertical gap starts a new cell.
CELL_GAP = 24
# Text starting within this distance of the header continues the previous page.
CONTINUATION_MARGIN = 25

COLUMN_SPECS = [
    ("full_name", 55, 140),
    ("birth_date_text", 140, 215),
    ("gender", 215, 260),
    ("nationality", 260, 310),
    ("ethnicity", 310, 345),
    ("religion", 345, 395),
    ("home_town", 395, 472),
    ("residence", 472, 545),
    ("general_education", 545, 590),
    # "Chuyên môn, nghiệp vụ" and "Học hàm, học vị" are separate sub-columns
    # under the "Trình độ" header; reading them as one interleaves the words.
    ("professional_qualification", 590, 650),
    ("academic_title", 650, 720),
    ("political_theory", 720, 784),
    ("foreign_language", 784, 837),
    ("occupation_position", 837, 910),
    ("workplace", 910, 991),
    ("party_joined_on", 991, 1071),
    ("national_assembly_history", 1071, 1124),
    ("peoples_council_history", 1124, 1195),
]

OUTPUT_COLUMNS = [
    "source_pdf_name",
    "source_page",
    "source_row_number",
    "province_code",
    "province_name",
    "electoral_unit_number",
    "electoral_unit_description",
    "full_name",
    "full_name_ascii",
    "birth_date_text",
    "birth_year",
    "gender",
    "nationality",
    "ethnicity",
    "religion",
    "home_town",
    "residence",
    "general_education",
    "professional_qualification",
    "academic_title",
    "political_theory",
    "foreign_language",
    "occupation_position",
    "workplace",
    "party_joined_on",
    "national_assembly_history",
    "peoples_council_history",
    "notes",
    "raw_text",
    "source_data",
    "term_number",
    "term_label",
]


@dataclass
class Word:
    text: str
    x_center: float
    y_center: float
    y_min: float


# Lowercase fragments produced when narrow PDF columns wrap a single word
# mid-syllable (e.g. "Phườ" + "ng", "Quản" + "g", "Bunga" + "ri"). None of
# these can stand alone as a Vietnamese word.
WRAPPED_FRAGMENT_RE = re.compile(
    r"^(?:ng|nh|ch|ri|g|n|t|c|m|p|h)(?:[,.;:)]|$)"
)
ACADEMIC_TITLE_NORMALIZATIONS = {
    "Phó giáo sư, Tiến sĩ": "Phó Giáo sư, Tiến sĩ",
}


def normalize_space(value: str) -> str:
    value = value.replace("\u00a0", " ")
    value = re.sub(r"\s+", " ", value)
    return value.strip()


def clean_cell_text(value: str, column: str | None = None) -> str:
    text = normalize_space(value)
    if not text:
        return ""
    # Remove stray spaces before punctuation introduced by PDF layout splits.
    text = re.sub(r"\s+([,;:.])", r"\1", text)
    # Rejoin year ranges broken at a hyphen, e.g. "2021- 2026" -> "2021-2026".
    text = re.sub(r"(\d{4})-\s+(\d{4})", r"\1-\2", text)
    # Rejoin years split across a semicolon/line break, e.g. ";2 021-" -> "; 2021-".
    text = re.sub(r";\s*(\d)\s+(\d{3})-", r"; \1\2-", text)
    if column == "academic_title":
        text = ACADEMIC_TITLE_NORMALIZATIONS.get(text, text)
    return text


def make_ascii(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    stripped = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    stripped = stripped.replace("Đ", "D").replace("đ", "d")
    return normalize_space(stripped)


def extract_bbox_xml(pdf_path: Path) -> str:
    return subprocess.check_output(
        ["pdftotext", "-bbox-layout", str(pdf_path), "-"],
        text=True,
    )


def parse_page_context(
    pages: list[ET.Element],
) -> dict[int, dict[str, str | int | None]]:
    page_context: dict[int, dict[str, str | int | None]] = {}
    province_code: int | None = None
    province_name: str | None = None
    electoral_unit_number: int | None = None
    electoral_unit_description: str | None = None

    combined_pattern = re.compile(
        r"^\s*(\d+)\s*[–-]\s+((?:THÀNH PHỐ|TỈNH)\b.+?)\s*$"
    )
    name_only_pattern = re.compile(
        r"^\s*[–-]\s+((?:THÀNH PHỐ|TỈNH)\b.+?)\s*$"
    )
    number_only_pattern = re.compile(r"^\s*(\d+)\s*$")
    electoral_pattern = re.compile(r"^\s*Đơn vị bầu cử số\s+(\d+):\s*(.+?)\s*$")

    for page_number, page in enumerate(pages, 1):
        heading_lines: list[tuple[float, float, str]] = []
        for line in page.findall(".//x:line", NS):
            words = read_words(line)
            if not words:
                continue
            y_min = min(word.y_min for word in words)
            if y_min > 220:
                continue
            x_center = sum(word.x_center for word in words) / len(words)
            text = normalize_space(" ".join(word.text for word in words))
            if text:
                heading_lines.append((y_min, x_center, text))

        # Some province headers render as two separate lines, e.g.
        # line A: "10"   line B: "– TỈNH CAO BẰNG"
        # Rejoin each name-only header with the number printed just before it.
        normalized: list[tuple[float, float, str]] = []
        used: set[int] = set()
        for index, (y_min, x_center, text) in enumerate(heading_lines):
            name_match = name_only_pattern.match(text)
            if name_match:
                province_number: int | None = None
                for j, (other_y, other_x, other_text) in enumerate(heading_lines):
                    if j == index or j in used:
                        continue
                    number_match = number_only_pattern.fullmatch(other_text)
                    if (
                        number_match
                        and abs(other_y - y_min) < 10
                        and other_x < x_center
                    ):
                        province_number = int(number_match.group(1))
                        used.add(j)
                        break
                if province_number is not None:
                    normalized.append(
                        (y_min, x_center, f"{province_number} – {name_match.group(1)}")
                    )
                    used.add(index)
                    continue
            normalized.append((y_min, x_center, text))

        normalized.sort(key=lambda item: item[0])
        collecting_electoral = False

        for _, _, line in normalized:
            province_match = combined_pattern.match(line)
            if province_match:
                province_code = int(province_match.group(1))
                province_name = province_match.group(2)
                collecting_electoral = False
                continue

            electoral_match = electoral_pattern.match(line)
            if electoral_match:
                electoral_unit_number = int(electoral_match.group(1))
                electoral_unit_description = electoral_match.group(2)
                collecting_electoral = True
                continue

            if collecting_electoral and not (
                line.startswith("TT Họ và tên")
                or line.startswith("Trình độ")
                or combined_pattern.match(line)
            ):
                electoral_unit_description = normalize_space(
                    f"{electoral_unit_description} {line}"
                )
            else:
                collecting_electoral = False

        page_context[page_number] = {
            "province_code": province_code,
            "province_name": province_name,
            "electoral_unit_number": electoral_unit_number,
            "electoral_unit_description": electoral_unit_description,
        }

    return page_context


def read_words(line: ET.Element) -> list[Word]:
    words = []
    for word in line.findall("x:word", NS):
        text = html.unescape(word.text or "").strip()
        if not text:
            continue
        x_min = float(word.attrib["xMin"])
        x_max = float(word.attrib["xMax"])
        y_min = float(word.attrib["yMin"])
        y_max = float(word.attrib["yMax"])
        words.append(
            Word(
                text=text,
                x_center=(x_min + x_max) / 2,
                y_center=(y_min + y_max) / 2,
                y_min=y_min,
            )
        )
    return words


def assign_column(x_center: float) -> str | None:
    for name, x_min, x_max in COLUMN_SPECS:
        if x_min <= x_center < x_max:
            return name
    return None


def split_into_cells(words: list[Word]) -> list[list[Word]]:
    """Split one column's words into vertical runs separated by blank space."""
    runs: list[list[Word]] = []
    for word in sorted(words, key=lambda item: item.y_center):
        if runs and word.y_center - runs[-1][-1].y_center <= CELL_GAP:
            runs[-1].append(word)
        else:
            runs.append([word])
    return runs


def group_lines(words: list[Word]) -> list[list[Word]]:
    lines: list[list[Word]] = []
    for word in sorted(words, key=lambda item: item.y_center):
        if lines and word.y_center - lines[-1][-1].y_center <= 3:
            lines[-1].append(word)
        else:
            lines.append([word])
    return lines


def lines_middle(lines: list[list[Word]]) -> float:
    return (lines[0][0].y_center + lines[-1][-1].y_center) / 2


def segment_run(
    run: list[Word],
    row_markers: list[tuple[int, float]],
    may_continue: bool,
) -> tuple[list[Word], list[tuple[int, list[Word]]]]:
    """Split one column run into cells.

    Cells are vertically centred on their row number, but adjacent cells can
    touch, and a run at the top of a page may start with text continued from
    the previous page. The run is cut into consecutive line segments so that
    each row number it covers gets the segment best centred on it; anything
    above the first segment is continuation text when ``may_continue``.

    Returns (continued words, [(row number, words), ...]).
    """
    lines = group_lines(run)
    top, bottom = lines[0][0].y_center, lines[-1][-1].y_center
    markers = sorted(row_markers, key=lambda marker: marker[1])
    covered = [m for m in markers if top - 5 <= m[1] <= bottom + 5]

    def flat(part: list[list[Word]]) -> list[Word]:
        return [word for line in part for word in line]

    if not covered:
        if may_continue and (not markers or bottom < markers[0][1]):
            return run, []
        middle = lines_middle(lines)
        row_number, _ = min(markers, key=lambda m: abs(m[1] - middle))
        return [], [(row_number, run)]

    n, k = len(lines), len(covered)
    if n < k:
        # Fewer lines than rows: give each line to its nearest covered row.
        cells: dict[int, list[Word]] = {}
        for line in lines:
            y = lines_middle([line])
            row_number, _ = min(covered, key=lambda m: abs(m[1] - y))
            cells.setdefault(row_number, []).extend(line)
        return [], list(cells.items())

    def cost(i: int, j: int, marker_y: float) -> float:
        return abs(lines_middle(lines[i:j]) - marker_y)

    # best[c][i]: minimal cost of assigning lines[i:] to covered[c:].
    inf = float("inf")
    best = [[inf] * (n + 1) for _ in range(k + 1)]
    cut = [[0] * (n + 1) for _ in range(k + 1)]
    best[k][n] = 0.0
    for c in range(k - 1, -1, -1):
        for i in range(n - 1, -1, -1):
            for j in range(i + 1, n - (k - c - 1) + 1):
                value = cost(i, j, covered[c][1]) + best[c + 1][j]
                if value < best[c][i]:
                    best[c][i], cut[c][i] = value, j

    starts = range(0, n - k + 1) if may_continue else range(0, 1)
    start = min(starts, key=lambda i: best[0][i])
    cells_out: list[tuple[int, list[Word]]] = []
    i = start
    for c in range(k):
        j = cut[c][i]
        cells_out.append((covered[c][0], flat(lines[i:j])))
        i = j
    return flat(lines[:start]), cells_out


def join_line_texts(line_texts: list[str]) -> str:
    if not line_texts:
        return ""
    result = line_texts[0]
    for nxt in line_texts[1:]:
        if not nxt:
            continue
        first_token = nxt.split(" ", 1)[0]
        if (
            result
            and result[-1].isalpha()
            and WRAPPED_FRAGMENT_RE.match(first_token)
        ):
            result += nxt
        elif result.endswith("-") and nxt[0].isdigit():
            result += nxt
        elif re.search(r";\d$", result) and re.match(r"^\d{3}-", nxt):
            result = result[:-1] + " " + result[-1] + nxt
        else:
            result += " " + nxt
    return normalize_space(result)


def join_words(words: list[Word], column: str | None = None) -> str:
    if not words:
        return ""
    words = sorted(words, key=lambda item: (round(item.y_center, 1), item.x_center))
    lines: list[list[Word]] = []
    for word in words:
        if not lines or abs(lines[-1][0].y_center - word.y_center) > 3:
            lines.append([word])
        else:
            lines[-1].append(word)
    line_texts = [
        " ".join(item.text for item in sorted(line, key=lambda w: w.x_center))
        for line in lines
    ]
    return clean_cell_text(join_line_texts(line_texts), column)


def extract_rows(pdf_path: Path) -> list[dict[str, str | int]]:
    xml_text = extract_bbox_xml(pdf_path)
    root = ET.fromstring(xml_text)
    pages = root.findall(".//x:page", NS)
    page_context = parse_page_context(pages)

    rows: list[dict[str, str | int]] = []
    source_row_number = 0

    for page_number, page in enumerate(pages, 1):
        row_markers: list[tuple[int, float]] = []
        row_words: dict[int, dict[str, list[Word]]] = {}
        # Vertical centres of the "TT" cell in each table header on the page.
        # Header words sit within ~45pt of it and must not leak into rows.
        header_centers: list[float] = []

        for block in page.findall(".//x:block", NS):
            lines = block.findall("x:line", NS)
            block_words = [word for line in lines for word in read_words(line)]
            if not block_words:
                continue

            block_text = normalize_space(" ".join(word.text for word in block_words))
            x_center = sum(word.x_center for word in block_words) / len(block_words)
            y_center = sum(word.y_center for word in block_words) / len(block_words)

            if x_center < 55 and re.fullmatch(r"\d+", block_text):
                row_number = int(block_text)
                row_markers.append((row_number, y_center))
                row_words.setdefault(row_number, {name: [] for name, _, _ in COLUMN_SPECS})

        for line in page.findall(".//x:line", NS):
            for word in read_words(line):
                if word.x_center < 55 and word.text == "TT":
                    header_centers.append(word.y_center)

        if not header_centers:
            continue

        table_top = max(header_centers) + HEADER_BELOW
        column_words: dict[str, list[Word]] = {name: [] for name, _, _ in COLUMN_SPECS}
        for line in page.findall(".//x:line", NS):
            for word in read_words(line):
                if word.x_center < 55 or word.y_center <= table_top:
                    continue
                # Page number printed in the footer.
                if word.text == str(page_number) and word.y_center > 760:
                    continue
                column = assign_column(word.x_center)
                if column is not None:
                    column_words[column].append(word)

        # Cells are vertically centred and can be much taller than the gap to
        # the next row, so assigning single words to the nearest row number
        # splits tall cells. Instead group each column into vertical runs of
        # text and cut each run into cells centred on the row numbers.
        for column, words in column_words.items():
            for run in split_into_cells(words):
                may_continue = bool(rows) and (
                    run[0].y_center - table_top <= CONTINUATION_MARGIN
                    or not row_markers
                )
                continued, cells = segment_run(run, row_markers, may_continue)
                if continued and rows:
                    # The last row of the previous page spills onto this page.
                    rows[-1][column] = clean_cell_text(
                        join_line_texts([str(rows[-1][column]), join_words(continued, column)]),
                        column,
                    )
                for row_number, cell in cells:
                    row_words[row_number][column].extend(cell)

        for pdf_row_number, _ in sorted(row_markers, key=lambda item: item[1]):
            source_row_number += 1
            context = page_context[page_number]
            record: dict[str, str | int] = {
                "source_pdf_name": pdf_path.name,
                "source_page": page_number,
                "source_row_number": source_row_number,
                "province_code": context["province_code"] or "",
                "province_name": context["province_name"] or "",
                "electoral_unit_number": context["electoral_unit_number"] or "",
                "electoral_unit_description": clean_cell_text(
                    str(context["electoral_unit_description"] or "")
                ),
                "notes": "",
                "term_number": 16,
                "term_label": "Vietnam National Assembly Term 16",
            }

            for column_name, _, _ in COLUMN_SPECS:
                record[column_name] = join_words(
                    row_words[pdf_row_number][column_name], column_name
                )

            record["full_name_ascii"] = make_ascii(str(record["full_name"]))

            birth_date = str(record["birth_date_text"])
            birth_year_match = re.search(r"(\d{4})$", birth_date)
            record["birth_year"] = int(birth_year_match.group(1)) if birth_year_match else ""

            raw_payload = {
                "pdf_row_number": pdf_row_number,
                "province_code": context["province_code"],
                "province_name": context["province_name"],
                "electoral_unit_number": context["electoral_unit_number"],
                "electoral_unit_description": context["electoral_unit_description"],
            }
            record["source_data"] = json.dumps(raw_payload, ensure_ascii=False)
            rows.append(record)

    # Built after all pages, since rows can continue onto the next page.
    for record in rows:
        record["raw_text"] = normalize_space(
            " | ".join(
                str(record[column])
                for column, _, _ in COLUMN_SPECS
                if str(record[column]).strip()
            )
        )

    return rows


def write_csv(output_path: Path, rows: list[dict[str, str | int]]) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=OUTPUT_COLUMNS)
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()

    rows = extract_rows(args.input)
    write_csv(args.output, rows)
    print(f"Wrote {len(rows)} rows to {args.output}")


if __name__ == "__main__":
    main()
