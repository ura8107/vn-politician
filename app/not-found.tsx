import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page-surface min-h-[60vh]">
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <div className="rounded-3xl border border-dashed border-border bg-card/70 p-6 sm:p-8">
          <h1 className="text-2xl font-semibold">Page not found</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            The page or member you were looking for doesn&apos;t exist.
          </p>
          <Link
            href="/members"
            className="mt-6 inline-flex rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:bg-brand/90"
          >
            Browse all members
          </Link>
        </div>
      </div>
    </main>
  );
}
