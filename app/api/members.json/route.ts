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

function stripRawFields(member: AssemblyMemberProfile) {
  const { raw_text: _rawText, source_data: _sourceData, ...clean } = member;
  void _rawText;
  void _sourceData;
  return clean;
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
  const includeRaw = sp.get("include_raw") === "1" || sp.get("include_raw") === "true";
  const download = sp.get("download") === "1" || sp.get("download") === "true";

  const payload = includeRaw ? filtered : filtered.map(stripRawFields);

  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": CACHE_CONTROL,
    "X-Total-Count": String(payload.length),
  };
  if (download) {
    headers["Content-Disposition"] =
      'attachment; filename="vietnam-national-assembly-term-16.json"';
  }

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers,
  });
}
