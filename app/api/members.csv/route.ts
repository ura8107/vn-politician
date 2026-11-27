import { NextRequest, NextResponse } from "next/server";
import {
  filterMembers,
  normalizeMembersQueryState,
  type AssemblyMemberProfile,
  type MembersSearchParams,
} from "@/lib/members";
import { getAllMembersFull } from "@/lib/members-data";

export const dynamic = "force-dynamic";

const CACHE_CONTROL =
  "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";

const CSV_COLUMNS: Array<keyof AssemblyMemberProfile> = [
  "id",
  "source_row_number",
  "source_page",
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
  "term_number",
  "term_label",
];

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: NextRequest) {
  const members = await getAllMembersFull();
  if (!members) {
    return NextResponse.json(
      { error: "Member database is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const sp = request.nextUrl.searchParams;
  const searchParams: MembersSearchParams = {
    q: sp.get("q") ?? undefined,
    province: sp.get("province") ?? undefined,
    unit: sp.get("unit") ?? undefined,
    gender: sp.get("gender") ?? undefined,
    incumbency: sp.get("incumbency") ?? undefined,
    party: sp.get("party") ?? undefined,
    ethnicity: sp.get("ethnicity") ?? undefined,
    age: sp.get("age") ?? undefined,
    sort: sp.get("sort") ?? "official_order",
    dir: sp.get("dir") ?? "asc",
    order: sp.get("order") ?? undefined,
  };

  const state = normalizeMembersQueryState(searchParams);
  const filtered = filterMembers(members, state);

  const lines = [
    CSV_COLUMNS.join(","),
    ...filtered.map((row) =>
      CSV_COLUMNS.map((col) => escapeCsvCell(row[col])).join(","),
    ),
  ];

  // Include UTF-8 BOM so Vietnamese diacritics open cleanly in Excel.
  const body = "\uFEFF" + lines.join("\r\n") + "\r\n";

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="vietnam-national-assembly-term-16.csv"',
      "Cache-Control": CACHE_CONTROL,
      "X-Total-Count": String(filtered.length),
    },
  });
}
