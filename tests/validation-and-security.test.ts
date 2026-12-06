import test from "node:test";
import assert from "node:assert/strict";
import { csvCell } from "@/lib/csv";
import { detectImageMimeFromBytes, isSafeImageUrl } from "@/lib/storage";
import { EMAIL_RE, PHONE_RE } from "@/lib/validation";

test("EMAIL_RE & PHONE_RE menerima format valid dan menolak format cacat", () => {
  assert.equal(EMAIL_RE.test("penghuni@gmail.com"), true);
  assert.equal(EMAIL_RE.test("owner@example.com"), true);
  assert.equal(EMAIL_RE.test("mahasiswa@kampus.ac.id"), true);
  assert.equal(EMAIL_RE.test("tanpa-domain@"), false);
  assert.equal(EMAIL_RE.test("tanpa-at.com"), false);

  assert.equal(PHONE_RE.test("081234567890"), true);
  assert.equal(PHONE_RE.test("6281234567890"), true);
  assert.equal(PHONE_RE.test("08123"), false);
  assert.equal(PHONE_RE.test("071234567890"), false);
  assert.equal(PHONE_RE.test("0812abc67890"), false);
});

test("csvCell menetralisir potensi CSV formula injection dan menjaga angka", () => {
  assert.equal(csvCell("=CMD()"), `"'=CMD()"`);
  assert.equal(csvCell("+1+1"), `"'+1+1"`);
  assert.equal(csvCell("-10"), `"'-10"`);
  assert.equal(csvCell("@SUM(A1:A2)"), `"'@SUM(A1:A2)"`);
  assert.equal(csvCell("\t=1"), `"'\t=1"`);
  assert.equal(csvCell("\r=1"), `"'\r=1"`);
  assert.equal(csvCell('Kamar "Melati"'), `"Kamar ""Melati"""`);
  assert.equal(csvCell(1500000), `"1500000"`);
  assert.equal(csvCell(null), `""`);
});

test("detectImageMimeFromBytes & isSafeImageUrl memvalidasi file dan URL dengan ketat", () => {
  assert.deepEqual(detectImageMimeFromBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), {
    mime: "image/jpeg",
    ext: "jpg",
  });
  assert.deepEqual(
    detectImageMimeFromBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    { mime: "image/png", ext: "png" },
  );
  assert.deepEqual(detectImageMimeFromBytes(Buffer.from("RIFF1234WEBP")), {
    mime: "image/webp",
    ext: "webp",
  });
  assert.equal(detectImageMimeFromBytes(Buffer.from("<svg><script>alert(1)</script></svg>")), null);
  assert.equal(detectImageMimeFromBytes(Buffer.from("plain text")), null);

  assert.equal(isSafeImageUrl("/uploads/rooms/abc.jpg"), true);
  assert.equal(isSafeImageUrl("https://cdn.example.com/rooms/abc.webp"), true);
  assert.equal(isSafeImageUrl("http://insecure.example.com/a.jpg"), false);
  assert.equal(isSafeImageUrl("javascript:alert(1)"), false);
  assert.equal(isSafeImageUrl("//evil.example/a.png"), false);
  assert.equal(isSafeImageUrl("/uploads/../secret.png"), false);
});
