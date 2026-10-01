import { DataUnavailable } from "@/components/data-unavailable";
import { getDB } from "@/lib/d1";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Raw data (JSON)",
};

async function getAllMembers() {
  try {
    const db = await getDB();
    const { results } = await db
      .prepare("SELECT * FROM assembly_members ORDER BY full_name ASC")
      .all();
    return results;
  } catch (e) {
    console.error("Failed to load members for JSON view", e);
    return null;
  }
}

export default async function MembersJsonPage() {
  const results = await getAllMembers();

  return (
    <main className="page-surface min-h-screen">
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="text-3xl font-semibold">Raw data (JSON)</h1>
        {results ? (
          <>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              The full dataset of {results.length} deputies, one object per
              deputy, with the biographical fields from the official list
              published under Resolution No. 232/NQ-HĐBCQG. Machine-readable
              and free to use.
            </p>
            <pre className="mt-8 overflow-x-auto rounded-3xl border border-border bg-stone-950 p-4 text-xs leading-6 text-stone-50 sm:p-6 sm:text-sm">
              {JSON.stringify(results, null, 2)}
            </pre>
          </>
        ) : (
          <div className="mt-8">
            <DataUnavailable retryHref="/members/json" />
          </div>
        )}
      </div>
    </main>
  );
}
