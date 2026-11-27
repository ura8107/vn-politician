"use client";

import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatProvince, sortProvinces } from "@/lib/format";
import {
  buildMembersHref,
  buildMembersQueryString,
  buildSearchHaystack,
  DEFAULT_DIRECTION,
  DEFAULT_PAGE_SIZE,
  DEFAULT_SORT,
  foldText,
  formatGenderShort,
  formatMemberName,
  getMemberAge,
  getPriorTermCount,
  hasActiveFilters,
  isPartyMember,
  isReelected,
  normalizeMembersQueryState,
  ORDER_OPTIONS,
  PAGE_SIZES,
  selectMembersPage,
  type AgeGroupFilter,
  type AssemblyMemberListItem,
  type EthnicityFilter,
  type GenderFilter,
  type IncumbencyFilter,
  type MembersQueryState,
  type PageSize,
  type PartyFilter,
  type SortDirection,
  type SortKey,
} from "@/lib/members";
import { cn } from "@/lib/utils";

export const LAST_MEMBERS_HREF_KEY = "vn-politician:last-members-href";

type Props = {
  members: AssemblyMemberListItem[];
  initialState: MembersQueryState;
};

const selectClass =
  "h-10 w-full rounded-xl border border-input bg-card px-3 text-sm shadow-sm outline-none transition focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";
const labelClass =
  "text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground";

const AGE_GROUP_LABELS: Record<Exclude<AgeGroupFilter, "">, string> = {
  "under-40": "Under 40",
  "40-49": "40–49",
  "50-59": "50–59",
  "60-plus": "60+",
};

/** Highlight query terms inside `text` while matching Vietnamese diacritics loosely. */
function HighlightText({ text, terms }: { text: string; terms: string[] }) {
  if (!text || terms.length === 0) return <>{text}</>;

  // Map each folded character back to the original UTF-16 index in `text`.
  const origIndices: number[] = [];
  let folded = "";
  let i = 0;
  while (i < text.length) {
    const cp = text.codePointAt(i)!;
    const ch = String.fromCodePoint(cp);
    const f = foldText(ch);
    for (let k = 0; k < f.length; k++) {
      folded += f[k];
      origIndices.push(i);
    }
    i += ch.length;
  }

  const ranges: Array<[number, number]> = [];
  for (const term of terms) {
    if (!term) continue;
    let pos = 0;
    while (pos < folded.length) {
      const idx = folded.indexOf(term, pos);
      if (idx === -1) break;
      const startOrig = origIndices[idx];
      const endFoldIdx = idx + term.length;
      const endOrig =
        endFoldIdx < origIndices.length ? origIndices[endFoldIdx] : text.length;
      ranges.push([startOrig, endOrig]);
      pos = idx + term.length;
    }
  }

  if (ranges.length === 0) return <>{text}</>;

  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [ranges[0]];
  for (let r = 1; r < ranges.length; r++) {
    const prev = merged[merged.length - 1];
    if (ranges[r][0] <= prev[1]) {
      prev[1] = Math.max(prev[1], ranges[r][1]);
    } else {
      merged.push(ranges[r]);
    }
  }

  const parts: Array<{ text: string; hit: boolean }> = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      parts.push({ text: text.slice(cursor, start), hit: false });
    }
    parts.push({ text: text.slice(start, end), hit: true });
    cursor = end;
  }
  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor), hit: false });
  }

  return (
    <>
      {parts.map((part, index) =>
        part.hit ? (
          <mark
            key={index}
            className="rounded bg-amber-200/80 px-0.5 text-foreground dark:bg-emerald-500/30"
          >
            {part.text}
          </mark>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

/** Page numbers with ellipses, e.g. 1 … 4 5 [6] 7 8 … 10 */
function pageItems(current: number, total: number): (number | "…")[] {
  const pages = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((p) => pages.add(p));
  if (current >= total - 2) {
    [total - 3, total - 2, total - 1].forEach((p) => pages.add(p));
  }
  const sorted = [...pages]
    .filter((p) => p >= 1 && p <= total)
    .sort((a, b) => a - b);
  const items: (number | "…")[] = [];
  sorted.forEach((p, index) => {
    if (index > 0 && p - sorted[index - 1] > 1) items.push("…");
    items.push(p);
  });
  return items;
}

function PaginationBar({
  page,
  totalPages,
  onPageChange,
  compact = false,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  compact?: boolean;
}) {
  if (totalPages <= 1) return null;
  const btnClass =
    "inline-flex h-9 min-w-9 items-center justify-center rounded-full px-3 text-sm transition-colors";

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        "flex flex-wrap items-center justify-center gap-1 px-4 sm:justify-between sm:px-6",
        compact ? "border-b border-border py-2.5" : "border-t border-border py-4",
      )}
    >
      <p className="hidden text-xs text-muted-foreground sm:block">
        Page {page} of {totalPages}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-1">
        {page > 1 ? (
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            className={cn(btnClass, "hover:bg-muted")}
            aria-label="Previous page"
          >
            ←
          </button>
        ) : null}
        {pageItems(page, totalPages).map((item, index) =>
          item === "…" ? (
            <span
              key={`gap-${index}`}
              className={cn(btnClass, "text-muted-foreground")}
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              aria-current={item === page ? "page" : undefined}
              className={cn(
                btnClass,
                item === page
                  ? "bg-brand font-semibold text-brand-foreground"
                  : "hover:bg-muted",
              )}
            >
              {item}
            </button>
          ),
        )}
        {page < totalPages ? (
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            className={cn(btnClass, "hover:bg-muted")}
            aria-label="Next page"
          >
            →
          </button>
        ) : null}
      </div>
    </nav>
  );
}

function SortHeader({
  state,
  sort,
  label,
  defaultDirection = "asc",
  onToggle,
}: {
  state: MembersQueryState;
  sort: SortKey;
  label: string;
  defaultDirection?: SortDirection;
  onToggle: (sort: SortKey, direction: SortDirection) => void;
}) {
  const active = state.sort === sort;
  const nextDirection: SortDirection = active
    ? state.direction === "asc"
      ? "desc"
      : "asc"
    : defaultDirection;
  const Icon = !active
    ? ArrowUpDown
    : state.direction === "asc"
      ? ArrowUp
      : ArrowDown;

  return (
    <th
      scope="col"
      aria-sort={
        active
          ? state.direction === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
      className="px-5 py-3 font-medium"
    >
      <button
        type="button"
        onClick={() => onToggle(sort, nextDirection)}
        className={cn(
          "inline-flex items-center gap-1.5 hover:text-foreground",
          active && "text-foreground",
        )}
      >
        {label}
        <Icon size={14} aria-hidden className={active ? "" : "opacity-50"} />
      </button>
    </th>
  );
}

function summarizeUnitDescription(desc: string | null | undefined): string {
  if (!desc) return "";
  const cleaned = desc.replace(/^Gồm\s+(?:các\s+)?/i, "").trim();
  return cleaned.length > 52 ? `${cleaned.slice(0, 52)}…` : cleaned;
}

function formatOrdinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function MembersExplorer({ members, initialState }: Props) {
  const router = useRouter();
  const [state, setState] = useState<MembersQueryState>(initialState);
  const [filtersOpen, setFiltersOpen] = useState(() =>
    Boolean(
      initialState.unit ||
        initialState.gender ||
        initialState.incumbency ||
        initialState.party ||
        initialState.ethnicity ||
        initialState.ageGroup,
    ),
  );
  const searchInputRef = useRef<HTMLInputElement>(null);
  const topSectionRef = useRef<HTMLElement>(null);

  // Precompute diacritic-folded search haystacks once for instant <1ms filtering.
  const haystacks = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of members) {
      map.set(member.id, buildSearchHaystack(member));
    }
    return map;
  }, [members]);

  // Province options with seat counts.
  const provinceOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const member of members) {
      if (!member.province_name) continue;
      counts.set(
        member.province_name,
        (counts.get(member.province_name) ?? 0) + 1,
      );
    }
    return sortProvinces([...counts.keys()]).map((value) => ({
      value,
      label: formatProvince(value),
      count: counts.get(value) ?? 0,
    }));
  }, [members]);

  // Electoral unit options for the currently selected province.
  const unitOptions = useMemo(() => {
    if (!state.province) return [];
    const byUnit = new Map<
      number,
      { number: number; description: string; count: number }
    >();
    for (const member of members) {
      if (
        member.province_name !== state.province ||
        !member.electoral_unit_number
      ) {
        continue;
      }
      const existing = byUnit.get(member.electoral_unit_number);
      if (existing) {
        existing.count += 1;
      } else {
        byUnit.set(member.electoral_unit_number, {
          number: member.electoral_unit_number,
          description: member.electoral_unit_description ?? "",
          count: 1,
        });
      }
    }
    return [...byUnit.values()].sort((a, b) => a.number - b.number);
  }, [members, state.province]);

  const result = useMemo(
    () => selectMembersPage(members, state, haystacks),
    [members, state, haystacks],
  );

  const searchTerms = useMemo(
    () => foldText(state.query).split(/[\s,]+/).filter(Boolean),
    [state.query],
  );

  const currentHref = useMemo(
    () => buildMembersHref(state, { page: result.page }),
    [state, result.page],
  );

  const exportQuery = useMemo(
    () =>
      buildMembersQueryString(state, {
        page: 1,
        pageSize: DEFAULT_PAGE_SIZE,
      }),
    [state],
  );

  // Keep URL and sessionStorage in sync without triggering full server round-trips.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.pathname + window.location.search !== currentHref) {
      window.history.replaceState(null, "", currentHref);
    }
    try {
      window.sessionStorage.setItem(LAST_MEMBERS_HREF_KEY, currentHref);
    } catch {
      // Ignore storage quota/privacy mode errors.
    }
  }, [currentHref]);

  // Follow browser back/forward navigation.
  useEffect(() => {
    function handlePopState() {
      const sp = new URLSearchParams(window.location.search);
      setState(
        normalizeMembersQueryState({
          q: sp.get("q") ?? undefined,
          province: sp.get("province") ?? undefined,
          unit: sp.get("unit") ?? undefined,
          gender: sp.get("gender") ?? undefined,
          incumbency: sp.get("incumbency") ?? undefined,
          party: sp.get("party") ?? undefined,
          ethnicity: sp.get("ethnicity") ?? undefined,
          age: sp.get("age") ?? undefined,
          sort: sp.get("sort") ?? undefined,
          dir: sp.get("dir") ?? undefined,
          order: sp.get("order") ?? undefined,
          page: sp.get("page") ?? undefined,
          per_page: sp.get("per_page") ?? undefined,
        }),
      );
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Press "/" anywhere outside an input to focus the search box.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      searchInputRef.current?.focus();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function updateState(patch: Partial<MembersQueryState>, resetPage = true) {
    setState((prev) => {
      const next: MembersQueryState = {
        ...prev,
        ...patch,
        page: resetPage ? 1 : (patch.page ?? prev.page),
      };
      if (patch.province !== undefined && patch.province !== prev.province) {
        next.unit = "";
      }
      return next;
    });
  }

  function resetAll() {
    setState({
      query: "",
      province: "",
      unit: "",
      gender: "",
      incumbency: "",
      party: "",
      ethnicity: "",
      ageGroup: "",
      sort: DEFAULT_SORT,
      direction: DEFAULT_DIRECTION,
      page: 1,
      pageSize: state.pageSize,
    });
  }

  function handlePageChange(nextPage: number) {
    updateState({ page: nextPage }, false);
    topSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const secondaryFilterCount = [
    state.unit,
    state.gender,
    state.incumbency,
    state.party,
    state.ethnicity,
    state.ageGroup,
  ].filter(Boolean).length;

  const activeChips: Array<{ key: string; label: string; onRemove: () => void }> = [];
  if (state.query) {
    activeChips.push({
      key: "q",
      label: `Search: “${state.query}”`,
      onRemove: () => updateState({ query: "" }),
    });
  }
  if (state.province) {
    activeChips.push({
      key: "province",
      label: `Province: ${formatProvince(state.province)}`,
      onRemove: () => updateState({ province: "", unit: "" }),
    });
  }
  if (state.unit) {
    activeChips.push({
      key: "unit",
      label: `Unit ${state.unit}`,
      onRemove: () => updateState({ unit: "" }),
    });
  }
  if (state.gender) {
    activeChips.push({
      key: "gender",
      label: `Gender: ${formatGenderShort(state.gender)}`,
      onRemove: () => updateState({ gender: "" }),
    });
  }
  if (state.incumbency) {
    activeChips.push({
      key: "incumbency",
      label:
        state.incumbency === "first-time"
          ? "First-time deputy"
          : "Re-elected deputy",
      onRemove: () => updateState({ incumbency: "" }),
    });
  }
  if (state.party) {
    activeChips.push({
      key: "party",
      label: state.party === "non-party" ? "Non-party" : "Party member",
      onRemove: () => updateState({ party: "" }),
    });
  }
  if (state.ethnicity) {
    activeChips.push({
      key: "ethnicity",
      label:
        state.ethnicity === "minority"
          ? "Ethnic minorities"
          : "Ethnicity: Kinh",
      onRemove: () => updateState({ ethnicity: "" }),
    });
  }
  if (state.ageGroup) {
    activeChips.push({
      key: "age",
      label: `Age: ${AGE_GROUP_LABELS[state.ageGroup]}`,
      onRemove: () => updateState({ ageGroup: "" }),
    });
  }

  const femalePct =
    result.total > 0
      ? Math.round((result.summary.femaleCount / result.total) * 100)
      : 0;
  const reelectedPct =
    result.total > 0
      ? Math.round((result.summary.reelectedCount / result.total) * 100)
      : 0;

  const orderValue = `${state.sort}:${state.direction}`;
  const isFiltered = hasActiveFilters(state);

  return (
    <section
      ref={topSectionRef}
      className="overflow-hidden rounded-3xl border border-border bg-card/85 shadow-sm backdrop-blur"
    >
      {/* Primary search, province, sort bar */}
      <form
        method="GET"
        action="/members"
        role="search"
        onSubmit={(event) => event.preventDefault()}
        className="border-b border-border px-4 py-4 sm:px-6"
      >
        <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1.25fr)_minmax(0,1.15fr)_auto]">
          <div className="grid gap-1.5">
            <label htmlFor="q" className={labelClass}>
              Search{" "}
              <span className="font-normal normal-case tracking-normal text-muted-foreground/80">
                (diacritics optional · press /)
              </span>
            </label>
            <div className="relative">
              <Search
                size={15}
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                ref={searchInputRef}
                id="q"
                name="q"
                type="text"
                value={state.query}
                onChange={(event) => updateState({ query: event.target.value })}
                placeholder="Name, ward/district, position, workplace…"
                autoComplete="off"
                className="h-10 rounded-xl bg-card pl-9 pr-9 text-sm"
              />
              {state.query ? (
                <button
                  type="button"
                  onClick={() => {
                    updateState({ query: "" });
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X size={14} aria-hidden />
                </button>
              ) : null}
            </div>
          </div>

          <div className="grid gap-1.5">
            <label htmlFor="province" className={labelClass}>
              Province / City
            </label>
            <select
              id="province"
              name="province"
              value={state.province}
              onChange={(event) =>
                updateState({ province: event.target.value, unit: "" })
              }
              className={selectClass}
            >
              <option value="">All provinces ({members.length})</option>
              {provinceOptions.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label} ({item.count})
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-1.5">
            <label htmlFor="order" className={labelClass}>
              Sort by
            </label>
            <select
              id="order"
              name="order"
              value={orderValue}
              onChange={(event) => {
                const [sort, dir] = event.target.value.split(":");
                updateState({
                  sort: (sort as SortKey) || DEFAULT_SORT,
                  direction: (dir as SortDirection) || DEFAULT_DIRECTION,
                });
              }}
              className={selectClass}
            >
              {ORDER_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <noscript>
              <button
                type="submit"
                className="inline-flex h-10 items-center rounded-xl bg-brand px-4 text-sm font-medium text-brand-foreground"
              >
                Apply
              </button>
            </noscript>
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              aria-controls="advanced-filters"
              className={cn(
                "inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-medium transition-colors",
                filtersOpen || secondaryFilterCount > 0
                  ? "border-brand/50 bg-brand/10 text-brand"
                  : "border-border bg-card hover:bg-muted",
              )}
            >
              <SlidersHorizontal size={14} aria-hidden />
              Filters
              {secondaryFilterCount > 0 ? (
                <span className="ml-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1.5 text-[11px] font-semibold text-brand-foreground">
                  {secondaryFilterCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>

        {/* Collapsible secondary demographic & electoral filters */}
        {filtersOpen ? (
          <div
            id="advanced-filters"
            className="mt-4 grid gap-3 border-t border-border/70 pt-4 sm:grid-cols-2 lg:grid-cols-6"
          >
            <div className="grid gap-1.5">
              <label htmlFor="unit" className={labelClass}>
                Electoral unit
              </label>
              <select
                id="unit"
                name="unit"
                value={state.unit}
                disabled={!state.province}
                onChange={(event) => updateState({ unit: event.target.value })}
                className={selectClass}
              >
                <option value="">
                  {state.province
                    ? `All units (${unitOptions.length})`
                    : "Select province first"}
                </option>
                {unitOptions.map((u) => (
                  <option key={u.number} value={String(u.number)}>
                    Unit {u.number} ({u.count})
                    {u.description
                      ? ` — ${summarizeUnitDescription(u.description)}`
                      : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="gender" className={labelClass}>
                Gender
              </label>
              <select
                id="gender"
                name="gender"
                value={state.gender}
                onChange={(event) =>
                  updateState({ gender: event.target.value as GenderFilter })
                }
                className={selectClass}
              >
                <option value="">All genders</option>
                <option value="Nam">Male (Nam)</option>
                <option value="Nữ">Female (Nữ)</option>
              </select>
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="incumbency" className={labelClass}>
                Incumbency
              </label>
              <select
                id="incumbency"
                name="incumbency"
                value={state.incumbency}
                onChange={(event) =>
                  updateState({
                    incumbency: event.target.value as IncumbencyFilter,
                  })
                }
                className={selectClass}
              >
                <option value="">All deputies</option>
                <option value="first-time">First-time (New)</option>
                <option value="reelected">Re-elected</option>
              </select>
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="age" className={labelClass}>
                Age (in 2026)
              </label>
              <select
                id="age"
                name="age"
                value={state.ageGroup}
                onChange={(event) =>
                  updateState({
                    ageGroup: event.target.value as AgeGroupFilter,
                  })
                }
                className={selectClass}
              >
                <option value="">All ages</option>
                <option value="under-40">Under 40</option>
                <option value="40-49">40–49</option>
                <option value="50-59">50–59</option>
                <option value="60-plus">60+</option>
              </select>
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="party" className={labelClass}>
                Party status
              </label>
              <select
                id="party"
                name="party"
                value={state.party}
                onChange={(event) =>
                  updateState({ party: event.target.value as PartyFilter })
                }
                className={selectClass}
              >
                <option value="">All</option>
                <option value="member">Party member</option>
                <option value="non-party">Non-party</option>
              </select>
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="ethnicity" className={labelClass}>
                Ethnicity
              </label>
              <select
                id="ethnicity"
                name="ethnicity"
                value={state.ethnicity}
                onChange={(event) =>
                  updateState({
                    ethnicity: event.target.value as EthnicityFilter,
                  })
                }
                className={selectClass}
              >
                <option value="">All ethnicities</option>
                <option value="kinh">Kinh</option>
                <option value="minority">Ethnic minorities</option>
              </select>
            </div>
          </div>
        ) : null}

        {/* Active filter chips */}
        {activeChips.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 pt-1">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-xs font-medium text-brand hover:bg-brand/15"
              >
                <span>{chip.label}</span>
                <X size={12} aria-hidden />
              </button>
            ))}
            <button
              type="button"
              onClick={resetAll}
              className="rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Reset all
            </button>
          </div>
        ) : null}
      </form>

      {/* Result summary, facet stats, page size & export toolbar */}
      <div className="flex flex-col gap-3 border-b border-border bg-muted/25 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <p aria-live="polite" className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{result.total}</span>{" "}
            {result.total === 1 ? "deputy" : "deputies"}
            {result.total > state.pageSize
              ? ` · showing ${(result.page - 1) * state.pageSize + 1}–${
                  (result.page - 1) * state.pageSize + result.data.length
                }`
              : ""}
          </p>

          {result.total > 0 ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>
                Female:{" "}
                <strong className="font-medium text-foreground">
                  {result.summary.femaleCount}
                </strong>{" "}
                ({femalePct}%)
              </span>
              <span>·</span>
              <span>
                Re-elected:{" "}
                <strong className="font-medium text-foreground">
                  {result.summary.reelectedCount}
                </strong>{" "}
                ({reelectedPct}%)
              </span>
              {result.summary.averageAge !== null ? (
                <>
                  <span>·</span>
                  <span>
                    Avg age:{" "}
                    <strong className="font-medium text-foreground">
                      {result.summary.averageAge}
                    </strong>
                  </span>
                </>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span>Rows</span>
            <select
              aria-label="Rows per page"
              value={String(state.pageSize)}
              onChange={(event) =>
                updateState({
                  pageSize: Number.parseInt(event.target.value, 10) as PageSize,
                })
              }
              className="h-8 rounded-lg border border-input bg-card px-2 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size === 500 ? "All (500)" : size}
                </option>
              ))}
            </select>
          </label>

          <a
            href={
              exportQuery
                ? `/api/members.csv?${exportQuery}`
                : "/api/members.csv"
            }
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 font-medium text-foreground hover:bg-muted"
            title={
              isFiltered
                ? "Download currently filtered rows as CSV"
                : "Download all 500 deputies as CSV"
            }
          >
            <Download size={12} aria-hidden />
            CSV
          </a>
          <a
            href={
              exportQuery
                ? `/api/members.json?${exportQuery}&download=1`
                : "/api/members.json?download=1"
            }
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 font-medium text-foreground hover:bg-muted"
            title={
              isFiltered
                ? "Download currently filtered rows as JSON"
                : "Download all 500 deputies as JSON"
            }
          >
            <Download size={12} aria-hidden />
            JSON
          </a>
        </div>
      </div>

      {result.data.length === 0 ? (
        <div className="p-6">
          <div className="rounded-3xl border border-dashed border-border p-6 sm:p-8">
            <h2 className="text-xl font-semibold">No matching members</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Try broadening your filters or keyword. Search matches names,
              provinces, wards/districts, occupations, workplaces, and hometowns
              with or without Vietnamese diacritics (e.g. &ldquo;ba dinh&rdquo;).
            </p>
            <button
              type="button"
              onClick={resetAll}
              className="mt-6 inline-flex rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:bg-brand/90"
            >
              Reset all filters
            </button>
          </div>
        </div>
      ) : (
        <>
          <PaginationBar
            page={result.page}
            totalPages={result.totalPages}
            onPageChange={handlePageChange}
            compact
          />

          {/* Phones: one card per deputy. */}
          <ul className="divide-y divide-border md:hidden">
            {result.data.map((member) => {
              const displayName = formatMemberName(member.full_name);
              const age = getMemberAge(member.birth_year);
              const reelected = isReelected(member.national_assembly_history);
              const nonParty = !isPartyMember(member.party_joined_on);
              const unitDescMatched =
                searchTerms.length > 0 &&
                member.electoral_unit_description &&
                searchTerms.some((t) =>
                  foldText(member.electoral_unit_description!).includes(t),
                );

              return (
                <li key={member.id}>
                  <Link
                    href={`/members/${member.id}`}
                    className="block px-4 py-4 hover:bg-muted/50"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-semibold text-brand">
                        <HighlightText text={displayName} terms={searchTerms} />
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {member.birth_year
                          ? `${member.birth_year}${age ? ` (${age})` : ""}`
                          : ""}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>
                        <HighlightText
                          text={formatProvince(member.province_name)}
                          terms={searchTerms}
                        />
                        {member.electoral_unit_number
                          ? ` · Unit ${member.electoral_unit_number}`
                          : ""}
                      </span>
                      <span>·</span>
                      <span>{formatGenderShort(member.gender)}</span>
                      {reelected ? (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          Re-elected
                        </span>
                      ) : null}
                      {nonParty ? (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                          Non-party
                        </span>
                      ) : null}
                    </div>
                    {unitDescMatched && member.electoral_unit_description ? (
                      <span className="mt-1.5 block text-xs text-muted-foreground">
                        <HighlightText
                          text={member.electoral_unit_description}
                          terms={searchTerms}
                        />
                      </span>
                    ) : null}
                    {member.occupation_position ? (
                      <span className="mt-2 line-clamp-2 block text-sm leading-6">
                        <HighlightText
                          text={member.occupation_position}
                          terms={searchTerms}
                        />
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Tablets and up: sortable, clickable-row table. */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-muted/70 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <SortHeader
                    state={state}
                    sort={
                      state.sort === "full_name" ? "full_name" : "given_name"
                    }
                    label={
                      state.sort === "full_name" ? "Full name" : "Name (Tên)"
                    }
                    onToggle={(sort, direction) =>
                      updateState({ sort, direction })
                    }
                  />
                  <SortHeader
                    state={state}
                    sort="province_name"
                    label="Province"
                    onToggle={(sort, direction) =>
                      updateState({ sort, direction })
                    }
                  />
                  <SortHeader
                    state={state}
                    sort="official_order"
                    label="Unit"
                    onToggle={(sort, direction) =>
                      updateState({ sort, direction })
                    }
                  />
                  <SortHeader
                    state={state}
                    sort="birth_year"
                    label="Born"
                    defaultDirection="desc"
                    onToggle={(sort, direction) =>
                      updateState({ sort, direction })
                    }
                  />
                  <th scope="col" className="px-5 py-3 font-medium">
                    Position &amp; Workplace
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.data.map((member) => {
                  const displayName = formatMemberName(member.full_name);
                  const age = getMemberAge(member.birth_year);
                  const priorTerms = getPriorTermCount(
                    member.national_assembly_history,
                  );
                  const nonParty = !isPartyMember(member.party_joined_on);
                  const unitDescMatched =
                    searchTerms.length > 0 &&
                    member.electoral_unit_description &&
                    searchTerms.some((t) =>
                      foldText(member.electoral_unit_description!).includes(t),
                    );

                  return (
                    <tr
                      key={member.id}
                      onClick={(event) => {
                        const target = event.target as HTMLElement;
                        if (target.closest("a, button")) return;
                        if (window.getSelection()?.toString()) return;
                        router.push(`/members/${member.id}`);
                      }}
                      className="cursor-pointer border-t border-border align-top transition-colors hover:bg-muted/40"
                    >
                      <td className="px-5 py-4">
                        <Link
                          href={`/members/${member.id}`}
                          className="font-semibold text-brand hover:underline"
                        >
                          <HighlightText
                            text={displayName}
                            terms={searchTerms}
                          />
                        </Link>
                        {member.full_name_ascii ? (
                          <span className="block text-xs text-muted-foreground">
                            {formatMemberName(member.full_name_ascii)}
                          </span>
                        ) : null}
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                            {formatGenderShort(member.gender)}
                          </span>
                          {priorTerms > 0 ? (
                            <span
                              title={`Previous terms: ${member.national_assembly_history}`}
                              className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-300"
                            >
                              {formatOrdinal(priorTerms + 1)} term
                            </span>
                          ) : (
                            <span className="rounded-full bg-muted/70 px-2 py-0.5 text-muted-foreground">
                              1st term
                            </span>
                          )}
                          {nonParty ? (
                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-800 dark:text-amber-300">
                              Non-party
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <span>
                          <HighlightText
                            text={formatProvince(member.province_name) || "—"}
                            terms={searchTerms}
                          />
                        </span>
                        {unitDescMatched && member.electoral_unit_description ? (
                          <span className="mt-1 block max-w-[14rem] whitespace-normal text-xs leading-5 text-muted-foreground">
                            <HighlightText
                              text={member.electoral_unit_description}
                              terms={searchTerms}
                            />
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums">
                        {member.electoral_unit_number ? (
                          <span
                            title={member.electoral_unit_description ?? undefined}
                            className="inline-flex items-center rounded-lg bg-muted/70 px-2 py-0.5 text-xs font-medium"
                          >
                            Unit {member.electoral_unit_number}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums">
                        {member.birth_year ? (
                          <div>
                            <span className="font-medium">
                              {member.birth_year}
                            </span>
                            {age ? (
                              <span className="block text-xs text-muted-foreground">
                                Age {age}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <span className="line-clamp-2 leading-6">
                          {member.occupation_position ? (
                            <HighlightText
                              text={member.occupation_position}
                              terms={searchTerms}
                            />
                          ) : (
                            "—"
                          )}
                        </span>
                        {member.workplace ? (
                          <span className="mt-1 line-clamp-1 block text-xs text-muted-foreground">
                            <HighlightText
                              text={member.workplace}
                              terms={searchTerms}
                            />
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <PaginationBar
            page={result.page}
            totalPages={result.totalPages}
            onPageChange={handlePageChange}
          />
        </>
      )}
    </section>
  );
}
