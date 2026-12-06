import test from "node:test";
import assert from "node:assert/strict";
import {
  addOneMonth,
  formatMonthKey,
  formatRupiah,
  jakartaMonthBounds,
  jakartaMonthKey,
} from "@/lib/format";

test("jakartaMonthKey & jakartaMonthBounds menghormati zona Asia/Jakarta (+07:00)", () => {
  // 31 Jan 2026 18:00 UTC == 1 Feb 2026 01:00 WIB
  const wibFeb = new Date("2026-01-31T18:00:00.000Z");
  assert.equal(jakartaMonthKey(wibFeb), "2026-02");

  const bounds = jakartaMonthBounds("2026-12");
  assert.equal(bounds.start.toISOString(), "2026-11-30T17:00:00.000Z");
  assert.equal(bounds.end.toISOString(), "2026-12-31T17:00:00.000Z");
});

test("formatMonthKey, formatRupiah, dan addOneMonth bekerja konsisten", () => {
  assert.equal(formatMonthKey("2026-11"), "Nov 2026");
  assert.equal(formatMonthKey("2026-05"), "Mei 2026");

  const formatted = formatRupiah(1500000);
  assert.match(formatted, /Rp\s?1\.500\.000/);

  assert.equal(addOneMonth("2026-10-15T00:00:00.000Z"), "2026-11-15T00:00:00.000Z");
});
