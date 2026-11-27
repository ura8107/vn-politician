import { formatProvince } from "@/lib/format";

export type AssemblyMemberListItem = {
  id: string;
  full_name: string;
  full_name_ascii: string | null;
  province_code: number | null;
  province_name: string | null;
  electoral_unit_number: number | null;
  electoral_unit_description: string | null;
  birth_year: number | null;
  gender: string | null;
  ethnicity: string | null;
  religion: string | null;
  home_town: string | null;
  academic_title: string | null;
  professional_qualification: string | null;
  political_theory: string | null;
  foreign_language: string | null;
  occupation_position: string | null;
  workplace: string | null;
  party_joined_on: string | null;
  national_assembly_history: string | null;
  source_row_number: number | null;
};

export type AssemblyMemberProfile = AssemblyMemberListItem & {
  source_pdf_name: string | null;
  source_page: number | null;
  birth_date_text: string | null;
  nationality: string | null;
  residence: string | null;
  general_education: string | null;
  peoples_council_history: string | null;
  notes: string | null;
  raw_text: string | null;
  source_data: string | null;
  term_number: number | null;
  term_label: string | null;
  created_at: string | null;
};

export const ELECTION_YEAR = 2026;

export const SORT_KEYS = [
  "given_name",
  "full_name",
  "province_name",
  "official_order",
  "birth_year",
] as const;

export const DIRECTIONS = ["asc", "desc"] as const;
export const PAGE_SIZES = [25, 50, 100, 500] as const;

export const GENDERS = ["Nam", "Nữ"] as const;
export const INCUMBENCY_OPTIONS = ["first-time", "reelected"] as const;
export const PARTY_OPTIONS = ["member", "non-party"] as const;
export const ETHNICITY_OPTIONS = ["kinh", "minority"] as const;
export const AGE_GROUP_OPTIONS = [
  "under-40",
  "40-49",
  "50-59",
  "60-plus",
] as const;

export type SortKey = (typeof SORT_KEYS)[number];
export type SortDirection = (typeof DIRECTIONS)[number];
export type PageSize = (typeof PAGE_SIZES)[number];
export type GenderFilter = "" | (typeof GENDERS)[number];
export type IncumbencyFilter = "" | (typeof INCUMBENCY_OPTIONS)[number];
export type PartyFilter = "" | (typeof PARTY_OPTIONS)[number];
export type EthnicityFilter = "" | (typeof ETHNICITY_OPTIONS)[number];
export type AgeGroupFilter = "" | (typeof AGE_GROUP_OPTIONS)[number];

export type MembersSearchParams = {
  q?: string;
  province?: string;
  unit?: string;
  gender?: string;
  incumbency?: string;
  party?: string;
  ethnicity?: string;
  age?: string;
  sort?: string;
  dir?: string;
  order?: string;
  page?: string;
  per_page?: string;
};

export type MembersQueryState = {
  query: string;
  province: string;
  unit: string;
  gender: GenderFilter;
  incumbency: IncumbencyFilter;
  party: PartyFilter;
  ethnicity: EthnicityFilter;
  ageGroup: AgeGroupFilter;
  sort: SortKey;
  direction: SortDirection;
  page: number;
  pageSize: PageSize;
};

export const ORDER_OPTIONS = [
  { value: "given_name:asc", label: "Given name / Tên (A–Z)" },
  { value: "given_name:desc", label: "Given name / Tên (Z–A)" },
  { value: "full_name:asc", label: "Full name / Họ tên (A–Z)" },
  { value: "full_name:desc", label: "Full name / Họ tên (Z–A)" },
  { value: "province_name:asc", label: "Province (A–Z)" },
  { value: "province_name:desc", label: "Province (Z–A)" },
  { value: "official_order:asc", label: "Official list order (1→500)" },
  { value: "official_order:desc", label: "Official list order (500→1)" },
  { value: "birth_year:desc", label: "Age (youngest first)" },
  { value: "birth_year:asc", label: "Age (oldest first)" },
] as const;

export const DEFAULT_SORT: SortKey = "given_name";
export const DEFAULT_DIRECTION: SortDirection = "asc";
export const DEFAULT_PAGE_SIZE: PageSize = 50;

const collator = new Intl.Collator("vi", { sensitivity: "base" });

/** Lowercase and strip Vietnamese diacritics so "ha noi" matches "HÀ NỘI". */
export function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

/** Convert ALL CAPS Vietnamese names like "TÔ LÂM" into "Tô Lâm". */
export function formatMemberName(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .trim()
    .toLocaleLowerCase("vi")
    .replace(/(^|[\s(-])(\p{L})/gu, (_, sep: string, letter: string) =>
      sep + letter.toLocaleUpperCase("vi"),
    );
}

/** Split a Vietnamese full name into given name (last word) and surname/middle. */
export function splitVietnameseName(fullName: string): {
  givenName: string;
  familyAndMiddle: string;
} {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { givenName: parts[0] ?? "", familyAndMiddle: "" };
  }
  return {
    givenName: parts[parts.length - 1],
    familyAndMiddle: parts.slice(0, -1).join(" "),
  };
}

export function isNoneValue(value: string | null | undefined): boolean {
  if (!value) return true;
  const folded = foldText(value.trim());
  return folded === "" || folded === "khong" || folded === "-";
}

export function isReelected(history: string | null | undefined): boolean {
  return !isNoneValue(history);
}

export function isPartyMember(partyJoinedOn: string | null | undefined): boolean {
  return !isNoneValue(partyJoinedOn);
}

export function isKinhEthnicity(ethnicity: string | null | undefined): boolean {
  return foldText(ethnicity?.trim() ?? "") === "kinh";
}

export function getPriorTermCount(history: string | null | undefined): number {
  if (!isReelected(history)) return 0;
  return (history ?? "")
    .split(/[,;]+/)
    .map((part) => part.trim())
    .filter(Boolean).length;
}

export function getMemberAge(birthYear: number | null | undefined): number | null {
  if (!birthYear || birthYear < 1900 || birthYear > ELECTION_YEAR) return null;
  return ELECTION_YEAR - birthYear;
}

export function formatGenderLabel(gender: string | null | undefined): string {
  if (!gender) return "—";
  if (gender === "Nam") return "Male (Nam)";
  if (gender === "Nữ") return "Female (Nữ)";
  return gender;
}

export function formatGenderShort(gender: string | null | undefined): string {
  if (gender === "Nam") return "Male";
  if (gender === "Nữ") return "Female";
  return gender || "—";
}

export function matchesAgeGroup(
  birthYear: number | null | undefined,
  ageGroup: AgeGroupFilter,
): boolean {
  if (!ageGroup) return true;
  const age = getMemberAge(birthYear);
  if (age === null) return false;
  switch (ageGroup) {
    case "under-40":
      return age < 40;
    case "40-49":
      return age >= 40 && age <= 49;
    case "50-59":
      return age >= 50 && age <= 59;
    case "60-plus":
      return age >= 60;
  }
}

function normalizeSortKey(value: string | undefined): SortKey {
  if (value === "electoral_unit_number") return "official_order";
  return SORT_KEYS.includes(value as SortKey)
    ? (value as SortKey)
    : DEFAULT_SORT;
}

function normalizeDirection(value: string | undefined): SortDirection {
  return DIRECTIONS.includes(value as SortDirection)
    ? (value as SortDirection)
    : DEFAULT_DIRECTION;
}

function normalizePageSize(value: string | undefined): PageSize {
  const parsed = Number.parseInt(value ?? "", 10);
  return PAGE_SIZES.includes(parsed as PageSize)
    ? (parsed as PageSize)
    : DEFAULT_PAGE_SIZE;
}

export function normalizeMembersQueryState(
  params: MembersSearchParams,
): MembersQueryState {
  // `order=sort:dir` comes from the filter form when JavaScript is off.
  const [orderSort, orderDir] = params.order?.split(":") ?? [];
  const sortParam = params.sort ?? orderSort;
  const dirParam = params.dir ?? orderDir;

  const province = params.province?.trim() ?? "";
  const unitRaw = params.unit?.trim() ?? "";
  const unitNum = Number.parseInt(unitRaw, 10);
  const unit = province && Number.isFinite(unitNum) && unitNum > 0 ? String(unitNum) : "";

  const gender = GENDERS.includes(params.gender as (typeof GENDERS)[number])
    ? (params.gender as GenderFilter)
    : "";
  const incumbency = INCUMBENCY_OPTIONS.includes(
    params.incumbency as (typeof INCUMBENCY_OPTIONS)[number],
  )
    ? (params.incumbency as IncumbencyFilter)
    : "";
  const party = PARTY_OPTIONS.includes(
    params.party as (typeof PARTY_OPTIONS)[number],
  )
    ? (params.party as PartyFilter)
    : "";
  const ethnicity = ETHNICITY_OPTIONS.includes(
    params.ethnicity as (typeof ETHNICITY_OPTIONS)[number],
  )
    ? (params.ethnicity as EthnicityFilter)
    : "";
  const ageGroup = AGE_GROUP_OPTIONS.includes(
    params.age as (typeof AGE_GROUP_OPTIONS)[number],
  )
    ? (params.age as AgeGroupFilter)
    : "";

  return {
    query: params.q?.trim() ?? "",
    province,
    unit,
    gender,
    incumbency,
    party,
    ethnicity,
    ageGroup,
    sort: normalizeSortKey(sortParam),
    direction: normalizeDirection(dirParam),
    page: Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1),
    pageSize: normalizePageSize(params.per_page),
  };
}

export function buildMembersQueryString(
  state: MembersQueryState,
  overrides: Partial<MembersQueryState> = {},
): string {
  const next = { ...state, ...overrides };
  // Unit filter only applies when a province is selected.
  if (!next.province) {
    next.unit = "";
  }
  const params = new URLSearchParams();
  if (next.query.trim()) params.set("q", next.query.trim());
  if (next.province) params.set("province", next.province);
  if (next.unit) params.set("unit", next.unit);
  if (next.gender) params.set("gender", next.gender);
  if (next.incumbency) params.set("incumbency", next.incumbency);
  if (next.party) params.set("party", next.party);
  if (next.ethnicity) params.set("ethnicity", next.ethnicity);
  if (next.ageGroup) params.set("age", next.ageGroup);
  if (next.sort !== DEFAULT_SORT) params.set("sort", next.sort);
  if (next.direction !== DEFAULT_DIRECTION) params.set("dir", next.direction);
  if (next.pageSize !== DEFAULT_PAGE_SIZE) {
    params.set("per_page", String(next.pageSize));
  }
  if (next.page > 1) params.set("page", String(next.page));
  return params.toString();
}

export function buildMembersHref(
  state: MembersQueryState,
  overrides: Partial<MembersQueryState> = {},
): string {
  const query = buildMembersQueryString(state, overrides);
  return query ? `/members?${query}` : "/members";
}

function compareByGivenName(a: AssemblyMemberListItem, b: AssemblyMemberListItem) {
  const sa = splitVietnameseName(a.full_name);
  const sb = splitVietnameseName(b.full_name);
  return (
    collator.compare(sa.givenName, sb.givenName) ||
    collator.compare(sa.familyAndMiddle, sb.familyAndMiddle) ||
    (a.source_row_number ?? 0) - (b.source_row_number ?? 0)
  );
}

function compareMembers(sort: SortKey) {
  const byFullName = (a: AssemblyMemberListItem, b: AssemblyMemberListItem) =>
    collator.compare(a.full_name, b.full_name) ||
    (a.source_row_number ?? 0) - (b.source_row_number ?? 0);
  const byProvince = (a: AssemblyMemberListItem, b: AssemblyMemberListItem) =>
    collator.compare(
      formatProvince(a.province_name),
      formatProvince(b.province_name),
    );
  const byUnit = (a: AssemblyMemberListItem, b: AssemblyMemberListItem) =>
    (a.electoral_unit_number ?? 0) - (b.electoral_unit_number ?? 0);
  const byOfficial = (a: AssemblyMemberListItem, b: AssemblyMemberListItem) =>
    (a.source_row_number ?? 0) - (b.source_row_number ?? 0);
  const byBirthYear = (a: AssemblyMemberListItem, b: AssemblyMemberListItem) =>
    (a.birth_year ?? 0) - (b.birth_year ?? 0);

  switch (sort) {
    case "full_name":
      return byFullName;
    case "province_name":
      return (a: AssemblyMemberListItem, b: AssemblyMemberListItem) =>
        byProvince(a, b) || byUnit(a, b) || compareByGivenName(a, b);
    case "official_order":
      return byOfficial;
    case "birth_year":
      return (a: AssemblyMemberListItem, b: AssemblyMemberListItem) =>
        byBirthYear(a, b) || compareByGivenName(a, b);
    case "given_name":
    default:
      return compareByGivenName;
  }
}

export function buildSearchHaystack(member: AssemblyMemberListItem): string {
  return foldText(
    [
      member.full_name,
      member.full_name_ascii,
      member.province_name,
      member.electoral_unit_number ? `unit ${member.electoral_unit_number}` : "",
      member.electoral_unit_description,
      member.occupation_position,
      member.workplace,
      member.home_town,
      member.ethnicity,
      member.academic_title,
      member.professional_qualification,
      member.foreign_language,
      member.birth_year ? String(member.birth_year) : "",
    ]
      .filter(Boolean)
      .join(" "),
  );
}

export type FilteredMembersSummary = {
  femaleCount: number;
  reelectedCount: number;
  nonPartyCount: number;
  minorityCount: number;
  averageAge: number | null;
};

export function filterMembers<T extends AssemblyMemberListItem>(
  members: T[],
  state: MembersQueryState,
  haystacks?: Map<string, string>,
): T[] {
  const terms = foldText(state.query).split(/[\s,]+/).filter(Boolean);
  const unitNum = state.unit ? Number.parseInt(state.unit, 10) : null;

  const filtered = members.filter((member) => {
    if (state.province && member.province_name !== state.province) return false;
    if (unitNum !== null && member.electoral_unit_number !== unitNum) return false;
    if (state.gender && member.gender !== state.gender) return false;
    if (state.incumbency === "first-time" && isReelected(member.national_assembly_history)) {
      return false;
    }
    if (state.incumbency === "reelected" && !isReelected(member.national_assembly_history)) {
      return false;
    }
    if (state.party === "member" && !isPartyMember(member.party_joined_on)) {
      return false;
    }
    if (state.party === "non-party" && isPartyMember(member.party_joined_on)) {
      return false;
    }
    if (state.ethnicity === "kinh" && !isKinhEthnicity(member.ethnicity)) {
      return false;
    }
    if (state.ethnicity === "minority" && isKinhEthnicity(member.ethnicity)) {
      return false;
    }
    if (state.ageGroup && !matchesAgeGroup(member.birth_year, state.ageGroup)) {
      return false;
    }
    if (terms.length === 0) return true;
    const haystack = haystacks?.get(member.id) ?? buildSearchHaystack(member);
    return terms.every((term) => haystack.includes(term));
  });

  const compare = compareMembers(state.sort);
  const sign = state.direction === "asc" ? 1 : -1;
  filtered.sort((a, b) => sign * compare(a, b));
  return filtered;
}

export function summarizeMembers(
  members: AssemblyMemberListItem[],
): FilteredMembersSummary {
  let femaleCount = 0;
  let reelectedCount = 0;
  let nonPartyCount = 0;
  let minorityCount = 0;
  let ageSum = 0;
  let ageCount = 0;

  for (const m of members) {
    if (m.gender === "Nữ") femaleCount++;
    if (isReelected(m.national_assembly_history)) reelectedCount++;
    if (!isPartyMember(m.party_joined_on)) nonPartyCount++;
    if (!isKinhEthnicity(m.ethnicity)) minorityCount++;
    const age = getMemberAge(m.birth_year);
    if (age !== null) {
      ageSum += age;
      ageCount++;
    }
  }

  return {
    femaleCount,
    reelectedCount,
    nonPartyCount,
    minorityCount,
    averageAge: ageCount > 0 ? Math.round((ageSum / ageCount) * 10) / 10 : null,
  };
}

export function selectMembersPage(
  members: AssemblyMemberListItem[],
  state: MembersQueryState,
  haystacks?: Map<string, string>,
) {
  const filtered = filterMembers(members, state, haystacks);
  const summary = summarizeMembers(filtered);
  const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
  const page = Math.min(state.page, totalPages);
  const start = (page - 1) * state.pageSize;

  return {
    total: filtered.length,
    page,
    totalPages,
    summary,
    data: filtered.slice(start, start + state.pageSize),
  };
}

export function hasActiveFilters(state: MembersQueryState): boolean {
  return Boolean(
    state.query ||
      state.province ||
      state.unit ||
      state.gender ||
      state.incumbency ||
      state.party ||
      state.ethnicity ||
      state.ageGroup,
  );
}
