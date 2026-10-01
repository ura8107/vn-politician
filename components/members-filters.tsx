"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";

export const ORDER_OPTIONS = [
  { value: "full_name:asc", label: "Name (A–Z)" },
  { value: "full_name:desc", label: "Name (Z–A)" },
  { value: "province_name:asc", label: "Province (A–Z)" },
  { value: "province_name:desc", label: "Province (Z–A)" },
  { value: "electoral_unit_number:asc", label: "Official list order" },
] as const;

type Props = {
  query: string;
  province: string;
  order: string;
  provinces: { value: string; label: string }[];
};

const SEARCH_DELAY_MS = 350;

function buildHref(query: string, province: string, order: string) {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (province) params.set("province", province);
  const [sort, dir] = order.split(":");
  if (sort && sort !== "full_name") params.set("sort", sort);
  if (dir && dir !== "asc") params.set("dir", dir);
  const search = params.toString();
  return search ? `/members?${search}` : "/members";
}

const labelClass =
  "text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground";
const selectClass =
  "h-11 w-full rounded-2xl border border-input bg-card px-3 text-sm shadow-sm outline-none transition focus-visible:ring-1 focus-visible:ring-ring";

/**
 * Filters apply as you type or choose; without JavaScript the form still
 * submits as a plain GET request (the server also accepts `order`).
 */
export function MembersFilters({ query, province, order, provinces }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [text, setText] = useState(query);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // Follow back/forward navigation without clobbering in-progress typing.
  useEffect(() => {
    setText((current) => (current.trim() === query ? current : query));
  }, [query]);

  function navigate(nextQuery: string, nextProvince: string, nextOrder: string) {
    if (timer.current) clearTimeout(timer.current);
    startTransition(() => {
      router.replace(buildHref(nextQuery, nextProvince, nextOrder), {
        scroll: false,
      });
    });
  }

  return (
    <form
      method="GET"
      action="/members"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        navigate(text, province, order);
      }}
      className="grid gap-4 border-b border-border px-4 py-4 sm:px-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto]"
    >
      <div className="grid gap-2">
        <label htmlFor="q" className={labelClass}>
          Search
        </label>
        <div className="relative">
          <Search
            size={16}
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="q"
            name="q"
            type="search"
            value={text}
            onChange={(event) => {
              const value = event.target.value;
              setText(value);
              if (timer.current) clearTimeout(timer.current);
              timer.current = setTimeout(
                () => navigate(value, province, order),
                SEARCH_DELAY_MS,
              );
            }}
            placeholder="Name, province, or position"
            autoComplete="off"
            className="h-11 rounded-2xl bg-card pl-9"
          />
        </div>
      </div>

      <div className="grid gap-2">
        <label htmlFor="province" className={labelClass}>
          Province
        </label>
        <select
          id="province"
          name="province"
          value={province}
          onChange={(event) => navigate(text, event.target.value, order)}
          className={selectClass}
        >
          <option value="">All provinces</option>
          {provinces.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-2">
        <label htmlFor="order" className={labelClass}>
          Sort by
        </label>
        <select
          id="order"
          name="order"
          value={order}
          onChange={(event) => navigate(text, province, event.target.value)}
          className={selectClass}
        >
          {ORDER_OPTIONS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-end gap-3">
        <noscript>
          <button
            type="submit"
            className="inline-flex h-11 items-center rounded-full bg-brand px-5 text-sm font-medium text-brand-foreground"
          >
            Apply
          </button>
        </noscript>
        <Link
          href="/members"
          onClick={() => setText("")}
          className="inline-flex h-11 items-center justify-center rounded-full border border-border px-5 text-sm font-medium hover:bg-muted"
        >
          Reset
        </Link>
        <span
          aria-live="polite"
          className="hidden h-11 items-center text-xs text-muted-foreground md:inline-flex"
        >
          {isPending ? "Updating…" : ""}
        </span>
      </div>
    </form>
  );
}
