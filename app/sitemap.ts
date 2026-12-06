import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { siteConfig } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const entries: MetadataRoute.Sitemap = [
    {
      url: siteConfig.url,
      changeFrequency: "daily",
      priority: 1,
    },
  ];

  try {
    const rooms = await prisma.room.findMany({
      select: { id: true },
      orderBy: { room_number: "asc" },
    });
    for (const room of rooms) {
      entries.push({
        url: `${siteConfig.url}/kos/${encodeURIComponent(room.id)}`,
        changeFrequency: "daily",
        priority: 0.8,
      });
    }
  } catch {
    // Jika database tidak tersedia (misal saat prerender offline), tetap kembalikan root URL.
  }

  return entries;
}
