import type { MetadataRoute } from "next";
import { getAllMemberIds } from "@/lib/members-data";

export const dynamic = "force-dynamic";

const BASE_URL =
  process.env.NEXT_PUBLIC_APP_URL ??
  "https://vn-politician.matsuura-yuki-200095.workers.dev";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/`,
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${BASE_URL}/members`,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/members/json`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
  ];

  const ids = await getAllMemberIds();
  const memberEntries: MetadataRoute.Sitemap = ids.map((row) => ({
    url: `${BASE_URL}/members/${row.id}`,
    lastModified: row.created_at ? new Date(row.created_at) : undefined,
    changeFrequency: "yearly",
    priority: 0.6,
  }));

  return [...staticEntries, ...memberEntries];
}
