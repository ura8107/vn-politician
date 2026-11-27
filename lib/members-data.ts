import { getDB } from "@/lib/d1";
import type {
  AssemblyMemberListItem,
  AssemblyMemberProfile,
} from "@/lib/members";

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes per Worker isolate

const LIST_COLUMNS = [
  "id",
  "full_name",
  "full_name_ascii",
  "province_code",
  "province_name",
  "electoral_unit_number",
  "electoral_unit_description",
  "birth_year",
  "gender",
  "ethnicity",
  "religion",
  "home_town",
  "academic_title",
  "professional_qualification",
  "political_theory",
  "foreign_language",
  "occupation_position",
  "workplace",
  "party_joined_on",
  "national_assembly_history",
  "source_row_number",
].join(", ");

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

let listCache: CacheEntry<AssemblyMemberListItem[]> | null = null;
let fullCache: CacheEntry<AssemblyMemberProfile[]> | null = null;

function readCache<T>(entry: CacheEntry<T> | null): T | null {
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) return null;
  return entry.value;
}

export async function getListMembers(): Promise<AssemblyMemberListItem[] | null> {
  const cached = readCache(listCache);
  if (cached) return cached;

  try {
    const db = await getDB();
    const { results } = await db
      .prepare(
        `SELECT ${LIST_COLUMNS} FROM assembly_members ORDER BY source_row_number ASC`,
      )
      .all<AssemblyMemberListItem>();
    const rows = results ?? [];
    if (rows.length > 0) {
      listCache = { value: rows, expiresAt: Date.now() + CACHE_TTL_MS };
    }
    return rows;
  } catch (e) {
    console.error("Failed to load assembly members list", e);
    return null;
  }
}

export async function getAllMembersFull(): Promise<
  AssemblyMemberProfile[] | null
> {
  const cached = readCache(fullCache);
  if (cached) return cached;

  try {
    const db = await getDB();
    const { results } = await db
      .prepare("SELECT * FROM assembly_members ORDER BY source_row_number ASC")
      .all<AssemblyMemberProfile>();
    const rows = results ?? [];
    if (rows.length > 0) {
      fullCache = { value: rows, expiresAt: Date.now() + CACHE_TTL_MS };
    }
    return rows;
  } catch (e) {
    console.error("Failed to load full assembly members dataset", e);
    return null;
  }
}

export async function getMemberById(
  id: string,
): Promise<AssemblyMemberProfile | null> {
  const cached = readCache(fullCache);
  if (cached) {
    const found = cached.find((row) => row.id === id);
    if (found) return found;
  }

  const db = await getDB();
  const member = await db
    .prepare("SELECT * FROM assembly_members WHERE id = ?1 LIMIT 1")
    .bind(id)
    .first<AssemblyMemberProfile>();
  return member ?? null;
}

export async function getUnitColleagues(
  provinceName: string | null,
  unitNumber: number | null,
  excludeId: string,
): Promise<AssemblyMemberListItem[]> {
  if (!provinceName || !unitNumber) return [];

  const cached = readCache(listCache);
  if (cached) {
    return cached.filter(
      (m) =>
        m.province_name === provinceName &&
        m.electoral_unit_number === unitNumber &&
        m.id !== excludeId,
    );
  }

  try {
    const db = await getDB();
    const { results } = await db
      .prepare(
        `SELECT ${LIST_COLUMNS} FROM assembly_members WHERE province_name = ?1 AND electoral_unit_number = ?2 AND id != ?3 ORDER BY source_row_number ASC`,
      )
      .bind(provinceName, unitNumber, excludeId)
      .all<AssemblyMemberListItem>();
    return results ?? [];
  } catch (e) {
    console.error("Failed to load electoral unit colleagues", e);
    return [];
  }
}

export async function getNeighborMembers(
  sourceRowNumber: number | null,
): Promise<{
  prev: Pick<AssemblyMemberListItem, "id" | "full_name"> | null;
  next: Pick<AssemblyMemberListItem, "id" | "full_name"> | null;
}> {
  if (!sourceRowNumber) return { prev: null, next: null };

  const cached = readCache(listCache);
  if (cached) {
    const prev =
      cached.find((m) => m.source_row_number === sourceRowNumber - 1) ?? null;
    const next =
      cached.find((m) => m.source_row_number === sourceRowNumber + 1) ?? null;
    return {
      prev: prev ? { id: prev.id, full_name: prev.full_name } : null,
      next: next ? { id: next.id, full_name: next.full_name } : null,
    };
  }

  try {
    const db = await getDB();
    const { results } = await db
      .prepare(
        "SELECT id, full_name, source_row_number FROM assembly_members WHERE source_row_number IN (?1, ?2)",
      )
      .bind(sourceRowNumber - 1, sourceRowNumber + 1)
      .all<{ id: string; full_name: string; source_row_number: number }>();
    const rows = results ?? [];
    const prev = rows.find((r) => r.source_row_number === sourceRowNumber - 1);
    const next = rows.find((r) => r.source_row_number === sourceRowNumber + 1);
    return {
      prev: prev ? { id: prev.id, full_name: prev.full_name } : null,
      next: next ? { id: next.id, full_name: next.full_name } : null,
    };
  } catch {
    return { prev: null, next: null };
  }
}

export async function getAllMemberIds(): Promise<
  Array<{ id: string; created_at: string | null }>
> {
  const cached = readCache(listCache);
  if (cached) {
    return cached.map((m) => ({ id: m.id, created_at: null }));
  }

  try {
    const db = await getDB();
    const { results } = await db
      .prepare(
        "SELECT id, created_at FROM assembly_members ORDER BY source_row_number ASC",
      )
      .all<{ id: string; created_at: string | null }>();
    return results ?? [];
  } catch (e) {
    console.error("Failed to load member IDs for sitemap", e);
    return [];
  }
}

export async function getHomeStats() {
  const fallback = { total: 500, provinces: 34, sources: 1 };
  const cached = readCache(listCache);
  if (cached && cached.length > 0) {
    const provinces = new Set(
      cached.map((m) => m.province_name).filter(Boolean),
    ).size;
    return { total: cached.length, provinces, sources: 1 };
  }

  try {
    const db = await getDB();
    const row = await db
      .prepare(
        "SELECT COUNT(*) AS total, COUNT(DISTINCT province_name) AS provinces FROM assembly_members",
      )
      .first<{ total: number; provinces: number }>();
    if (!row || !row.total) return fallback;
    return {
      total: row.total,
      provinces: row.provinces,
      sources: 1,
    };
  } catch {
    return fallback;
  }
}
