import test from "node:test";
import assert from "node:assert/strict";
import { createSessionToken, parseSessionToken, SESSION_MAX_AGE } from "@/lib/session";

test("createSessionToken & parseSessionToken: round-trip untuk client dan owner", () => {
  const now = Date.now();
  const clientToken = createSessionToken("user_123", "client");
  const parsedClient = parseSessionToken(clientToken, now);
  assert.ok(parsedClient);
  assert.equal(parsedClient.id, "user_123");
  assert.equal(parsedClient.role, "client");
  assert.ok(parsedClient.exp > now);

  const ownerToken = createSessionToken("owner_1", "owner");
  const parsedOwner = parseSessionToken(ownerToken, now);
  assert.ok(parsedOwner);
  assert.equal(parsedOwner.id, "owner_1");
  assert.equal(parsedOwner.role, "owner");
});

test("parseSessionToken menolak token yang dimodifikasi, kedaluwarsa, atau rusak", () => {
  const token = createSessionToken("user_123", "client");
  const [payload, sig] = token.split(".");
  assert.ok(payload && sig);

  // Modifikasi signature
  const tamperedSig = `${sig.slice(0, -1)}${sig.endsWith("A") ? "B" : "A"}`;
  assert.equal(parseSessionToken(`${payload}.${tamperedSig}`, Date.now()), null);

  // Modifikasi payload menjadi owner tanpa tanda tangan valid
  const forgedPayload = Buffer.from(
    JSON.stringify({ id: "user_123", role: "owner", exp: Date.now() + 60_000 }),
  ).toString("base64url");
  assert.equal(parseSessionToken(`${forgedPayload}.${sig}`, Date.now()), null);

  // Kedaluwarsa
  const expiredAt = Date.now() + SESSION_MAX_AGE * 1000 + 10_000;
  assert.equal(parseSessionToken(token, expiredAt), null);

  // Format rusak atau kosong
  assert.equal(parseSessionToken(undefined, Date.now()), null);
  assert.equal(parseSessionToken("", Date.now()), null);
  assert.equal(parseSessionToken("bukan-token", Date.now()), null);
});
