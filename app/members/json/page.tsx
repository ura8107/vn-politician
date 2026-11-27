import { Download, FileCode2, FileSpreadsheet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DataUnavailable } from "@/components/data-unavailable";
import { getAllMembersFull } from "@/lib/members-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Open Data (JSON & CSV)",
  description:
    "Download or query the complete dataset of all 500 deputies elected to the 16th National Assembly of Vietnam as JSON or CSV.",
};

const API_EXAMPLES = [
  {
    label: "All 500 deputies (clean JSON)",
    path: "/api/members.json",
  },
  {
    label: "Filtered JSON (e.g. female deputies in Hà Nội)",
    path: "/api/members.json?province=TH%C3%80NH+PH%E1%BB%90+H%C3%80+N%E1%BB%98I&gender=N%E1%BB%AF",
  },
  {
    label: "Full JSON including raw PDF text",
    path: "/api/members.json?include_raw=1",
  },
  {
    label: "Spreadsheet-ready CSV (UTF-8 with BOM)",
    path: "/api/members.csv",
  },
];

export default async function MembersJsonPage() {
  const results = await getAllMembersFull();
  const sample = results
    ? results.slice(0, 3).map((row) => {
        const { raw_text: _rawText, source_data: _sourceData, ...clean } = row;
        void _rawText;
        void _sourceData;
        return clean;
      })
    : null;

  return (
    <main className="page-surface min-h-screen">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand/80">
            Open Data · Resolution 232/NQ-HĐBCQG
          </p>
          <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">
            Raw data &amp; API (JSON / CSV)
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
            Machine-readable dataset of all {results ? results.length : 500}{" "}
            deputies elected to the 16th National Assembly of Vietnam
            (2026–2031). Download directly or fetch programmatically via HTTP
            GET with optional filter parameters.
          </p>
        </header>

        {!results || !sample ? (
          <DataUnavailable retryHref="/members/json" />
        ) : (
          <>
            <section className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col justify-between rounded-3xl border border-border bg-card/85 p-6 shadow-sm">
                <div>
                  <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-brand">
                    <FileCode2 size={16} aria-hidden />
                    JSON Endpoint
                  </div>
                  <h2 className="mt-3 text-xl font-semibold">
                    /api/members.json
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    Returns a UTF-8 JSON array ({results.length} objects) with
                    HTTP caching headers and <code>X-Total-Count</code>. Supports
                    all filter query parameters used on{" "}
                    <Link href="/members" className="text-brand hover:underline">
                      /members
                    </Link>
                    .
                  </p>
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  <a
                    href="/api/members.json?download=1"
                    className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:bg-brand/90"
                  >
                    <Download size={15} aria-hidden />
                    Download JSON
                  </a>
                  <a
                    href="/api/members.json"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-full border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-muted"
                  >
                    Open raw JSON ↗
                  </a>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-3xl border border-border bg-card/85 p-6 shadow-sm">
                <div>
                  <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-brand">
                    <FileSpreadsheet size={16} aria-hidden />
                    CSV Export
                  </div>
                  <h2 className="mt-3 text-xl font-semibold">
                    /api/members.csv
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    RFC 4180 CSV with UTF-8 BOM so Vietnamese diacritics render
                    cleanly in Excel, Google Sheets, R, and pandas. Accepts the
                    same filter query parameters as the JSON API.
                  </p>
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  <a
                    href="/api/members.csv"
                    className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:bg-brand/90"
                  >
                    <Download size={15} aria-hidden />
                    Download CSV
                  </a>
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-border bg-card/85 p-6 shadow-sm">
              <h2 className="text-lg font-semibold">Query endpoints</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Supported parameters: <code>q</code>, <code>province</code>,{" "}
                <code>unit</code>, <code>gender</code> (<code>Nam</code> /{" "}
                <code>Nữ</code>), <code>incumbency</code> (
                <code>first-time</code> / <code>reelected</code>),{" "}
                <code>party</code> (<code>member</code> / <code>non-party</code>
                ), <code>ethnicity</code> (<code>kinh</code> /{" "}
                <code>minority</code>), <code>age</code> (<code>under-40</code>,{" "}
                <code>40-49</code>, <code>50-59</code>, <code>60-plus</code>),{" "}
                <code>sort</code>, <code>dir</code>, <code>include_raw=1</code>,{" "}
                <code>download=1</code>.
              </p>
              <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-muted/30">
                {API_EXAMPLES.map((example) => (
                  <li
                    key={example.path}
                    className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="text-sm font-medium">{example.label}</span>
                    <a
                      href={example.path}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate font-mono text-xs text-brand hover:underline"
                    >
                      {example.path}
                    </a>
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">
                  Sample preview (first {sample.length} of {results.length}{" "}
                  records)
                </h2>
                <a
                  href="/api/members.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium text-brand hover:underline"
                >
                  View full JSON ({results.length} records) ↗
                </a>
              </div>
              <pre className="mt-3 max-h-[36rem] overflow-auto rounded-3xl border border-border bg-stone-950 p-4 text-xs leading-6 text-stone-50 sm:p-6">
                {JSON.stringify(sample, null, 2)}
              </pre>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
