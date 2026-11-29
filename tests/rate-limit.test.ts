import test from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "@/lib/errors";
import { assertNotLimited, clientIp, recordHit, resetHits } from "@/lib/rate-limit";

test("rate-limit membatasi sesuai limit, mereset, dan kedaluwarsa setelah windowMs", () => {
  const keys = ["test:rate-limit:user-1"];
  const window = { limit: 3, windowMs: 60_000 };
  const t0 = 1_700_000_000_000;

  resetHits(keys);

  assertNotLimited(keys, window, t0);
  recordHit(keys, window, t0);
  recordHit(keys, window, t0 + 100);
  recordHit(keys, window, t0 + 200);

  assert.throws(
    () => assertNotLimited(keys, window, t0 + 300),
    (err: unknown) => err instanceof ApiError && err.status === 429,
  );

  // Lolos kembali setelah melewati windowMs
  assertNotLimited(keys, window, t0 + 60_500);

  // resetHits menghapus hit aktif
  recordHit(keys, window, t0 + 60_600);
  recordHit(keys, window, t0 + 60_700);
  recordHit(keys, window, t0 + 60_800);
  resetHits(keys);
  assertNotLimited(keys, window, t0 + 60_900);
});

test("clientIp memprioritaskan header proxy terpercaya", () => {
  const reqCf = new Request("http://localhost", {
    headers: {
      "cf-connecting-ip": "1.1.1.1",
      "x-vercel-forwarded-for": "2.2.2.2",
      "x-real-ip": "3.3.3.3",
      "x-forwarded-for": "4.4.4.4, 5.5.5.5",
    },
  });
  assert.equal(clientIp(reqCf), "1.1.1.1");

  const reqVercel = new Request("http://localhost", {
    headers: {
      "x-vercel-forwarded-for": "2.2.2.2, 9.9.9.9",
      "x-real-ip": "3.3.3.3",
      "x-forwarded-for": "4.4.4.4",
    },
  });
  assert.equal(clientIp(reqVercel), "2.2.2.2");

  const reqRealIp = new Request("http://localhost", {
    headers: { "x-real-ip": "3.3.3.3", "x-forwarded-for": "4.4.4.4" },
  });
  assert.equal(clientIp(reqRealIp), "3.3.3.3");

  const reqForwarded = new Request("http://localhost", {
    headers: { "x-forwarded-for": "4.4.4.4, 5.5.5.5" },
  });
  assert.equal(clientIp(reqForwarded), "4.4.4.4");

  const reqUnknown = new Request("http://localhost");
  assert.equal(clientIp(reqUnknown), "unknown");
});
