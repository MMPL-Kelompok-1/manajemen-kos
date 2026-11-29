function normalizeAppUrl(raw: string | undefined): string {
  const candidate = raw?.trim() || "http://localhost:3000";
  try {
    return new URL(candidate).toString().replace(/\/+$/, "");
  } catch {
    return "http://localhost:3000";
  }
}

export const siteConfig = {
  name: process.env.NEXT_PUBLIC_SITE_NAME?.trim() || "KosanKu",
  url: normalizeAppUrl(process.env.NEXT_PUBLIC_APP_URL),
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "kosanku@example.com",
  contactPhone: process.env.NEXT_PUBLIC_CONTACT_PHONE?.trim() || "+62 812-3456-7890",
  contactAddress: process.env.NEXT_PUBLIC_CONTACT_ADDRESS?.trim() || "Dekat kampus dan pusat kota",
} as const;
