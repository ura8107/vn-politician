"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="page-surface min-h-[60vh]">
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <div
          role="alert"
          className="rounded-3xl border border-dashed border-border bg-card/70 p-6 sm:p-8"
        >
          <h1 className="text-2xl font-semibold">Something went wrong</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            This page couldn&apos;t be loaded. Please try again in a moment.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-6 rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:bg-brand/90"
          >
            Try again
          </button>
        </div>
      </div>
    </main>
  );
}
