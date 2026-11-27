"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LAST_MEMBERS_HREF_KEY } from "@/components/members-explorer";

type Props = {
  className?: string;
  children?: React.ReactNode;
};

function isSafeMembersHref(value: string | null): value is string {
  return Boolean(
    value && (value === "/members" || value.startsWith("/members?")),
  );
}

export function BackToMembersLink({ className, children }: Props) {
  const [href, setHref] = useState("/members");

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(LAST_MEMBERS_HREF_KEY);
      if (isSafeMembersHref(saved)) {
        setHref(saved);
      }
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  return (
    <Link href={href} className={className}>
      {children ?? "← Back to members"}
    </Link>
  );
}
