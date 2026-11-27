import type { Metadata } from "next";
import { DataUnavailable } from "@/components/data-unavailable";
import { MembersExplorer } from "@/components/members-explorer";
import {
  buildMembersHref,
  normalizeMembersQueryState,
  type MembersSearchParams,
} from "@/lib/members";
import { getListMembers } from "@/lib/members-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Members",
  description:
    "Search, filter, and sort all 500 deputies elected to the 16th National Assembly of Vietnam by name, province, electoral unit, gender, age, and incumbency.",
};

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<MembersSearchParams>;
}) {
  const initialState = normalizeMembersQueryState(await searchParams);
  const members = await getListMembers();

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
            (232/NQ-HĐBCQG). Select any row to open the full profile.
          </p>
        </header>

        {!members ? (
          <DataUnavailable retryHref={buildMembersHref(initialState)} />
        ) : (
          <MembersExplorer members={members} initialState={initialState} />
        )}
      </div>
    </main>
  );
}
