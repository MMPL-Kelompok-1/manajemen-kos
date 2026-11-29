const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

// Sanitasi sel CSV untuk mencegah formula injection saat dibuka di Excel/Sheets.
export function csvCell(value: string | number | null): string {
  const raw = value === null ? "" : String(value);
  const text = typeof value === "string" && FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  return `"${text.replace(/"/g, '""')}"`;
}
