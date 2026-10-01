import Link from "next/link";

/** Shown instead of raw database errors, which are logged server-side. */
export function DataUnavailable({ retryHref }: { retryHref: string }) {
  return (
    <div
      role="alert"
      className="rounded-3xl border border-dashed border-border bg-card/70 p-6 sm:p-8"
    >
      <h2 className="text-xl font-semibold">Data is temporarily unavailable</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        We couldn&apos;t load the member database just now. Please try again in a
        moment.
      </p>
      <Link
        href={retryHref}
        className="mt-6 inline-flex rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:bg-brand/90"
      >
        Try again
      </Link>
    </div>
  );
}
