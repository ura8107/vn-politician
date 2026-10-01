import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DataUnavailable } from "@/components/data-unavailable";
import { MembersFilters } from "@/components/members-filters";
import { getDB } from "@/lib/d1";
import { formatProvince, sortProvinces } from "@/lib/format";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Members",
  description:
    "Search, sort, and filter all 500 deputies elected to the 16th National Assembly of Vietnam.",
};

const PAGE_SIZE = 50;

const SORT_KEYS = ["full_name", "province_name", "electoral_unit_number"] as const;
const DIRECTIONS = ["asc", "desc"] as const;

type SortKey = (typeof SORT_KEYS)[number];
type SortDirection = (typeof DIRECTIONS)[number];

type AssemblyMember = {
  id: string;
  full_name: string;
  full_name_ascii: string | null;
  occupation_position: string | null;
  province_code: number | null;
  province_name: string | null;
  electoral_unit_number: number | null;
  workplace: string | null;
  source_row_number: number | null;
};

type MembersSearchParams = {
  q?: string;
  sort?: string;
  dir?: string;
  order?: string;
  province?: string;
  page?: string;
};

type MembersQueryState = {
  query: string;
  sort: SortKey;
  direction: SortDirection;
  province: string;
  page: number;
};

function isSortKey(value: string | undefined): value is SortKey {
  return SORT_KEYS.includes(value as SortKey);
}

function isSortDirection(value: string | undefined): value is SortDirection {
  return DIRECTIONS.includes(value as SortDirection);
}

function normalizeMembersQueryState(
  params: MembersSearchParams,
): MembersQueryState {
  // `order=sort:dir` comes from the filter form when JavaScript is off.
  const [orderSort, orderDir] = params.order?.split(":") ?? [];
  const sortParam = params.sort ?? orderSort;
  const dirParam = params.dir ?? orderDir;

  return {
    query: params.q?.trim() ?? "",
    province: params.province?.trim() ?? "",
    sort: isSortKey(sortParam) ? sortParam : "full_name",
    direction: isSortDirection(dirParam) ? dirParam : "asc",
    page: Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1),
  };
}

/** Lowercase, strip Vietnamese diacritics, so "ha noi" matches "HÀ NỘI". */
function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

const collator = new Intl.Collator("vi");

function compareMembers(sort: SortKey) {
  const byName = (a: AssemblyMember, b: AssemblyMember) =>
    collator.compare(a.full_name, b.full_name);
  const byProvince = (a: AssemblyMember, b: AssemblyMember) =>
    collator.compare(
      formatProvince(a.province_name),
      formatProvince(b.province_name),
    );
  const byUnit = (a: AssemblyMember, b: AssemblyMember) =>
    (a.electoral_unit_number ?? 0) - (b.electoral_unit_number ?? 0);

  switch (sort) {
    case "province_name":
      return (a: AssemblyMember, b: AssemblyMember) =>
        byProvince(a, b) || byUnit(a, b) || byName(a, b);
    case "electoral_unit_number":
      // The official list order: province code, then electoral unit.
      return (a: AssemblyMember, b: AssemblyMember) =>
        (a.source_row_number ?? 0) - (b.source_row_number ?? 0);
    default:
      return byName;
  }
}

async function getAllMembers() {
  try {
    const db = await getDB();
    const { results } = await db
      .prepare(
        "SELECT id, full_name, full_name_ascii, occupation_position, province_code, province_name, electoral_unit_number, workplace, source_row_number FROM assembly_members",
      )
      .all<AssemblyMember>();
    return results ?? [];
  } catch (e) {
    console.error("Failed to load assembly members", e);
    return null;
  }
}

// The whole table is 500 rows, so filtering and sorting happen here rather
// than in SQL: SQLite's LIKE is only case-insensitive for ASCII and cannot
// ignore Vietnamese diacritics.
function selectMembers(members: AssemblyMember[], state: MembersQueryState) {
  const terms = fold(state.query).split(/[\s,]+/).filter(Boolean);
  const filtered = members.filter((member) => {
    if (state.province && member.province_name !== state.province) {
      return false;
    }
    if (terms.length === 0) return true;
    const haystack = fold(
      [
        member.full_name,
        member.province_name,
        member.occupation_position,
        member.workplace,
      ]
        .filter(Boolean)
        .join(" "),
    );
    return terms.every((term) => haystack.includes(term));
  });

  const compare = compareMembers(state.sort);
  const sign = state.direction === "asc" ? 1 : -1;
  filtered.sort((a, b) => sign * compare(a, b));

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(state.page, totalPages);
  return {
    total: filtered.length,
    page,
    totalPages,
    data: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
  };
}

function buildHref(
  state: MembersQueryState,
  overrides: Partial<MembersQueryState>,
) {
  const next = { ...state, ...overrides };
  const params = new URLSearchParams();
  if (next.query) params.set("q", next.query);
  if (next.province) params.set("province", next.province);
  if (next.sort !== "full_name") params.set("sort", next.sort);
  if (next.direction !== "asc") params.set("dir", next.direction);
  if (next.page > 1) params.set("page", String(next.page));
  const query = params.toString();
  return query ? `/members?${query}` : "/members";
}

/** Page numbers with ellipses, e.g. 1 … 4 5 [6] 7 8 … 10 */
function pageItems(current: number, total: number): (number | "…")[] {
  const pages = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((p) => pages.add(p));
  if (current >= total - 2) [total - 3, total - 2, total - 1].forEach((p) => pages.add(p));
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const items: (number | "…")[] = [];
  sorted.forEach((p, index) => {
    if (index > 0 && p - sorted[index - 1] > 1) items.push("…");
    items.push(p);
  });
  return items;
}

function Pagination({
  state,
  page,
  totalPages,
}: {
  state: MembersQueryState;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;
  const linkClass =
    "inline-flex h-9 min-w-9 items-center justify-center rounded-full px-3 text-sm";

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-center gap-1 border-t border-border px-4 py-4 sm:justify-between sm:px-6"
    >
      <p className="hidden text-sm text-muted-foreground sm:block">
        Page {page} of {totalPages}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-1">
        {page > 1 ? (
          <Link
            href={buildHref(state, { page: page - 1 })}
            className={cn(linkClass, "hover:bg-muted")}
            aria-label="Previous page"
          >
            ←
          </Link>
        ) : null}
        {pageItems(page, totalPages).map((item, index) =>
          item === "…" ? (
            <span key={`gap-${index}`} className={cn(linkClass, "text-muted-foreground")}>
              …
            </span>
          ) : (
            <Link
              key={item}
              href={buildHref(state, { page: item })}
              aria-current={item === page ? "page" : undefined}
              className={cn(
                linkClass,
                item === page
                  ? "bg-brand font-semibold text-brand-foreground"
                  : "hover:bg-muted",
              )}
            >
              {item}
            </Link>
          ),
        )}
        {page < totalPages ? (
          <Link
            href={buildHref(state, { page: page + 1 })}
            className={cn(linkClass, "hover:bg-muted")}
            aria-label="Next page"
          >
            →
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

function SortHeader({
  state,
  sort,
  label,
}: {
  state: MembersQueryState;
  sort: SortKey;
  label: string;
}) {
  const active = state.sort === sort;
  const nextDirection: SortDirection =
    active && state.direction === "asc" ? "desc" : "asc";
  const Icon = !active ? ArrowUpDown : state.direction === "asc" ? ArrowUp : ArrowDown;

  return (
    <th
      scope="col"
      aria-sort={
        active ? (state.direction === "asc" ? "ascending" : "descending") : "none"
      }
      className="px-6 py-3 font-medium"
    >
      <Link
        href={buildHref(state, { sort, direction: nextDirection, page: 1 })}
        className={cn(
          "inline-flex items-center gap-1.5 hover:text-foreground",
          active && "text-foreground",
        )}
      >
        {label}
        <Icon size={14} aria-hidden className={active ? "" : "opacity-50"} />
      </Link>
    </th>
  );
}

function NoResults() {
  return (
    <div className="p-6">
      <div className="rounded-3xl border border-dashed border-border p-6 sm:p-8">
        <h2 className="text-xl font-semibold">No matching members</h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Try a different keyword or province. Searching works with or without
          Vietnamese diacritics (e.g. &ldquo;ha noi&rdquo;).
        </p>
        <Link
          href="/members"
          className="mt-6 inline-flex rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:bg-brand/90"
        >
          Reset filters
        </Link>
      </div>
    </div>
  );
}

function memberLocation(member: AssemblyMember) {
  return [
    formatProvince(member.province_name),
    member.electoral_unit_number ? `Unit ${member.electoral_unit_number}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<MembersSearchParams>;
}) {
  const state = normalizeMembersQueryState(await searchParams);
  const members = await getAllMembers();

  const provinces = members
    ? sortProvinces([
        ...new Set(
          members
            .map((member) => member.province_name)
            .filter((name): name is string => Boolean(name)),
        ),
      ])
    : [];
  const result = members ? selectMembers(members, state) : null;

  return (
    <main className="page-surface min-h-screen">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand/80">
            Term 16 · 2026–2031
          </p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
            National Assembly members
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
            Search, sort, and filter all 500 deputies elected to the 16th
            National Assembly of Vietnam, from the official list
            (232/NQ-HĐBCQG). Select a name to open the full profile.
          </p>
        </header>

        {!result ? (
          <DataUnavailable retryHref={buildHref(state, {})} />
        ) : (
          <section className="overflow-hidden rounded-3xl border border-border bg-card/85 shadow-sm backdrop-blur">
            <MembersFilters
              query={state.query}
              province={state.province}
              order={`${state.sort}:${state.direction}`}
              provinces={provinces.map((value) => ({
                value,
                label: formatProvince(value),
              }))}
            />

            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3 sm:px-6">
              <p className="text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {result.total}
                </span>{" "}
                {result.total === 1 ? "deputy" : "deputies"}
                {state.province ? ` in ${formatProvince(state.province)}` : ""}
                {state.query ? ` matching “${state.query}”` : ""}
                {result.total > PAGE_SIZE
                  ? ` · showing ${(result.page - 1) * PAGE_SIZE + 1}–${
                      (result.page - 1) * PAGE_SIZE + result.data.length
                    }`
                  : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                {provinces.length} provinces &amp; cities
              </p>
            </div>

            {result.data.length === 0 ? (
              <NoResults />
            ) : (
              <>
                {/* Phones: one card per deputy. */}
                <ul className="divide-y divide-border md:hidden">
                  {result.data.map((member) => (
                    <li key={member.id}>
                      <Link
                        href={`/members/${member.id}`}
                        className="block px-4 py-4 hover:bg-muted/50"
                      >
                        <span className="font-medium text-brand">
                          {member.full_name}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {memberLocation(member)}
                        </span>
                        {member.occupation_position ? (
                          <span className="mt-2 line-clamp-2 block text-sm leading-6">
                            {member.occupation_position}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>

                {/* Tablets and up: sortable table. */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-muted/70 text-muted-foreground">
                      <tr>
                        <SortHeader state={state} sort="full_name" label="Name" />
                        <SortHeader state={state} sort="province_name" label="Province" />
                        <SortHeader
                          state={state}
                          sort="electoral_unit_number"
                          label="Unit"
                        />
                        <th scope="col" className="px-6 py-3 font-medium">
                          Position
                        </th>
                        <th scope="col" className="px-6 py-3 font-medium">
                          Workplace
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.data.map((member) => (
                        <tr
                          key={member.id}
                          className="border-t border-border align-top hover:bg-muted/40"
                        >
                          <td className="px-6 py-4">
                            <Link
                              href={`/members/${member.id}`}
                              className="font-medium text-brand hover:underline"
                            >
                              {member.full_name}
                            </Link>
                            {member.full_name_ascii ? (
                              <span className="block text-xs text-muted-foreground">
                                {member.full_name_ascii}
                              </span>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-6 py-4">
                            {formatProvince(member.province_name) || "—"}
                          </td>
                          <td className="px-6 py-4 tabular-nums">
                            {member.electoral_unit_number || "—"}
                          </td>
                          <td className="px-6 py-4">
                            <span className="line-clamp-3">
                              {member.occupation_position || "—"}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span className="line-clamp-2">
                              {member.workplace || "—"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  state={state}
                  page={result.page}
                  totalPages={result.totalPages}
                />
              </>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
