import Link from "next/link";
import { DesktopNav, MobileNav } from "@/components/site-nav";
import { ThemeSwitcher } from "@/components/theme-switcher";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur">
      <div className="relative mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-950 text-xs font-bold text-emerald-50 dark:ring-1 dark:ring-emerald-700">
              NA
            </span>
            <span className="text-sm font-semibold leading-tight">
              Vietnam National Assembly
              <span className="block text-xs font-normal text-muted-foreground">
                Term 16 · 2026–2031
              </span>
            </span>
          </Link>
          <DesktopNav />
        </div>
        <div className="flex items-center gap-1">
          <ThemeSwitcher />
          <MobileNav />
        </div>
      </div>
    </header>
  );
}
