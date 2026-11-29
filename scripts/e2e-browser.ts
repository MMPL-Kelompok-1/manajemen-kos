import "dotenv/config";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { prisma } from "../lib/prisma";

const E2E_PORT = process.env.E2E_PORT || "3000";
const BASE_URL = (process.env.E2E_BASE_URL || `http://localhost:${E2E_PORT}`).replace(/\/+$/, "");
const CDP_URL = process.env.E2E_CDP_URL || "http://127.0.0.1:9222";
const DEV_LOG_PATH = process.env.E2E_DEV_LOG || "";

const PNG_1X1_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const TEST_IMAGE_PATH = "/tmp/e2e-test-image.png";
const FAKE_IMAGE_PATH = "/tmp/e2e-fake.jpg";

type StepResult = { name: string; ok: boolean; detail?: string };

function listFilesRecursive(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFilesRecursive(full));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

async function connectBrowser(): Promise<{ browser: Browser; viaCdp: boolean }> {
  if (process.env.E2E_CDP_URL) {
    try {
      const browser = await chromium.connectOverCDP(CDP_URL);
      return { browser, viaCdp: true };
    } catch {
      // fallback ke binary lokal
    }
  }

  const candidates = [
    process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    "/usr/bin/brave",
    "/usr/sbin/brave",
    "/usr/bin/brave-browser",
    "/opt/brave.com/brave/brave-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter((p): p is string => Boolean(p && fs.existsSync(p)));

  let lastError: unknown;
  for (const executablePath of candidates) {
    try {
      const browser = await chromium.launch({ executablePath, headless: true });
      return { browser, viaCdp: false };
    } catch (err) {
      lastError = err;
    }
  }

  if (candidates.length === 0) {
    try {
      const browser = await chromium.launch({ headless: true });
      return { browser, viaCdp: false };
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(
    `Gagal menjalankan browser E2E (Brave/Chromium): ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
  );
}

type DevServerHandle = {
  getLogs: () => string;
  stop: () => Promise<void>;
};

async function startDevServer(port: string, baseUrl: string): Promise<DevServerHandle> {
  const nextBin = path.join(process.cwd(), "node_modules", ".bin", "next");
  let logBuffer = "";

  const child = spawn(nextBin, ["dev", "--port", port], {
    cwd: process.cwd(),
    env: { ...process.env, NEXT_PUBLIC_APP_URL: baseUrl },
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stdout?.on("data", (chunk: Buffer) => {
    logBuffer += chunk.toString("utf-8");
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    logBuffer += chunk.toString("utf-8");
  });

  const stop = () =>
    new Promise<void>((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) {
        resolve();
        return;
      }
      const forceTimer = setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch {
          // already exited
        }
        resolve();
      }, 2000);
      child.once("exit", () => {
        clearTimeout(forceTimer);
        resolve();
      });
      try {
        child.kill("SIGTERM");
      } catch {
        clearTimeout(forceTimer);
        resolve();
      }
    });

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      void stop().then(() =>
        reject(new Error(`Timeout menunggu next dev siap.\nLog terakhir:\n${logBuffer.slice(-800)}`)),
      );
    }, 30_000);

    const onExit = (code: number | null) => {
      clearTimeout(timeout);
      clearInterval(poll);
      reject(
        new Error(
          `next dev berhenti lebih awal (code ${code}). Pastikan tidak ada npm run dev lain yang sedang berjalan.\n${logBuffer.slice(-800)}`,
        ),
      );
    };

    const poll = setInterval(() => {
      if (logBuffer.includes("Ready in")) {
        clearTimeout(timeout);
        clearInterval(poll);
        child.off("exit", onExit);
        resolve();
      }
    }, 100);

    child.once("exit", onExit);
  });

  return {
    getLogs: () => logBuffer,
    stop,
  };
}

async function waitForDevResetUrl(
  email: string,
  getLogs?: () => string,
  timeoutMs = 10_000,
): Promise<string> {
  if (!getLogs && !DEV_LOG_PATH) {
    throw new Error("Sumber log dev server tidak tersedia untuk membaca tautan reset sandi.");
  }
  const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`\\[DEV EMAIL\\] Reset sandi untuk ${escaped}: (https?:\\/\\/[^\\s]+)`, "g");
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const content = getLogs
      ? getLogs()
      : fs.existsSync(DEV_LOG_PATH)
        ? fs.readFileSync(DEV_LOG_PATH, "utf-8")
        : "";
    if (content) {
      const matches = [...content.matchAll(pattern)];
      const last = matches[matches.length - 1];
      if (last?.[1]) return last[1].trim();
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Tautan reset sandi untuk ${email} tidak ditemukan di log dev server`);
}

async function main() {
  const ts = Date.now();
  const tenant1Email = `e2e.penghuni.${ts}@example.com`;
  const tenant2Email = `e2e.penghuni2.${ts}@example.com`;
  const passwordInitial = "TestPassword123!";
  const passwordChanged = "TestPassword456!";
  const passwordReset = "TestPassword789!";
  const roomNumber99 = `E2E-99-${String(ts).slice(-4)}`;
  const roomNumber98 = `E2E-98-${String(ts).slice(-4)}`;

  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const ownerPassword = process.env.OWNER_PASSWORD?.trim();
  assert.ok(ownerEmail && ownerPassword, "OWNER_EMAIL dan OWNER_PASSWORD wajib tersedia di .env");

  const now = new Date();
  const initialRoom = await prisma.room.findFirst({
    where: {
      status: "available",
      orders: {
        none: {
          status: "pending",
          payments: {
            some: {
              status: "unpaid",
              OR: [{ method: "manual_transfer" }, { expired_at: { gt: now } }],
            },
          },
        },
      },
    },
    orderBy: { room_number: "asc" },
    select: { id: true, room_number: true, name: true },
  });
  assert.ok(initialRoom, "Minimal harus ada 1 kamar available tanpa pesanan aktif untuk diuji");

  fs.writeFileSync(TEST_IMAGE_PATH, Buffer.from(PNG_1X1_BASE64, "base64"));
  fs.writeFileSync(FAKE_IMAGE_PATH, "<svg><script>alert(1)</script></svg>", "utf-8");

  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  const uploadsBefore = new Set(listFilesRecursive(uploadsDir));

  let devServer: DevServerHandle | null = null;
  let browser: Browser | null = null;
  let viaCdp = false;
  const contexts: BrowserContext[] = [];
  const pageErrors: string[] = [];
  const server5xx: string[] = [];
  const results: StepResult[] = [];

  try {
    if (!DEV_LOG_PATH) {
      devServer = await startDevServer(E2E_PORT, BASE_URL);
    }
    const connected = await connectBrowser();
    browser = connected.browser;
    viaCdp = connected.viaCdp;

  function attachMonitoring(page: Page) {
    page.on("dialog", (dialog) => {
      void dialog.accept();
    });
    page.on("pageerror", (err) => {
      pageErrors.push(`${page.url()}: ${err.message}`);
    });
    page.on("response", (res) => {
      if (res.status() >= 500) {
        server5xx.push(`${res.status()} ${res.url()}`);
      }
    });
  }

  async function createIsolatedPage() {
    assert.ok(browser);
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    contexts.push(context);
    const page = await context.newPage();
    attachMonitoring(page);
    return { context, page };
  }

  async function signIn(page: Page, email: string, password: string) {
    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Masuk" }) }).first();
    await form.waitFor();
    await form.getByPlaceholder("nama@email.com").fill(email);
    await form.locator('input[type="password"]').fill(password);
    await form.locator('button[type="submit"]').click();
  }

  async function runStep(name: string, fn: () => Promise<string | void>) {
    try {
      const detail = await fn();
      results.push({ name, ok: true, detail: detail || undefined });
      console.log(`[PASS] ${name}${detail ? ` — ${detail}` : ""}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      results.push({ name, ok: false, detail: message });
      console.error(`[FAIL] ${name} — ${message}`);
      throw err;
    }
  }

    const { context: ctx1, page: page1 } = await createIsolatedPage();
    const { page: page2 } = await createIsolatedPage();

    // 1. Health Check
    await runStep("1. GET /api/health", async () => {
      const res = await page1.goto(`${BASE_URL}/api/health`, { waitUntil: "networkidle" });
      assert.equal(res?.status(), 200);
      const json = JSON.parse(await page1.locator("body").innerText()) as {
        status?: string;
        database?: string;
      };
      assert.equal(json.status, "ok");
      assert.equal(json.database, "ok");
    });

    // 2. SEO robots.txt & sitemap.xml
    await runStep("2. /robots.txt & /sitemap.xml", async () => {
      const robotsRes = await page1.request.get(`${BASE_URL}/robots.txt`);
      assert.equal(robotsRes.status(), 200);
      const robotsText = await robotsRes.text();
      assert.match(robotsText, /Sitemap:/i);

      const sitemapRes = await page1.request.get(`${BASE_URL}/sitemap.xml`);
      assert.equal(sitemapRes.status(), 200);
      const sitemapText = await sitemapRes.text();
      assert.match(sitemapText, /<urlset/);
      assert.match(sitemapText, new RegExp(initialRoom.id));
    });

    // 3. Custom 404
    await runStep("3. Custom 404 Page", async () => {
      const res = await page1.request.get(`${BASE_URL}/halaman-e2e-tidak-ada`);
      assert.equal(res.status(), 404);
      const html = await res.text();
      assert.match(html, /Halaman tidak ditemukan/);
      assert.match(html, /Kembali ke beranda/);
    });

    // 4. Landing page & Theme Toggle
    await runStep("4. Landing Page & Theme Toggle", async () => {
      await page1.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
      await page1.getByRole("heading", { level: 1 }).waitFor();
      const beforeDark = await page1.evaluate(() =>
        document.documentElement.classList.contains("dark"),
      );
      await page1.locator('button[aria-label^="Ganti ke tema"]').first().click();
      const afterDark = await page1.evaluate(() =>
        document.documentElement.classList.contains("dark"),
      );
      assert.notEqual(afterDark, beforeDark, "Tema tidak berubah saat toggle diklik");
      // Kembalikan ke tema awal
      await page1.locator('button[aria-label^="Ganti ke tema"]').first().click();
    });

    // 5. Detail kamar
    await runStep("5. Halaman Detail Kamar (/kos/[id])", async () => {
      await page1.goto(`${BASE_URL}/kos/${encodeURIComponent(initialRoom.id)}`, {
        waitUntil: "networkidle",
      });
      await page1.getByRole("heading", { level: 1 }).waitFor();
      await page1.getByRole("link", { name: "Pilih & daftar" }).waitFor();
    });

    // 6. Pendaftaran Penghuni 1 (non-Gmail) -> /dashboard/pembayaran
    await runStep("6. Daftar Penghuni (Non-Gmail) & Auto Tagihan", async () => {
      await page1.getByRole("link", { name: "Pilih & daftar" }).click();
      await page1.waitForURL(/\/login\?tab=daftar/);
      await page1.getByPlaceholder("Nama lengkap Anda").fill("E2E Penghuni Satu");
      await page1.getByPlaceholder("081234567890").fill("081234567891");
      await page1.getByPlaceholder("nama@email.com").fill(tenant1Email);
      await page1.locator('input[type="password"]').fill(passwordInitial);
      await page1.getByRole("button", { name: "Daftar akun" }).click();

      await page1.waitForURL(/\/dashboard\/pembayaran/, { timeout: 15_000 });
      await page1.getByRole("heading", { name: "Pembayaran" }).waitFor();
      await page1.getByRole("button", { name: "Saya sudah membayar" }).waitFor();
    });

    // 7. Navbar Login-Aware
    await runStep("7. Navbar Login-Aware (Tombol Dashboard)", async () => {
      await page1.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
      await page1.locator('header a[href="/dashboard"]:has-text("Dashboard")').waitFor();
      assert.equal(await page1.locator('header button:has-text("Masuk")').count(), 0);
    });

    // 8. Anti Double-Booking (Penghuni 2)
    await runStep("8. Anti Double-Booking Kamar", async () => {
      await page2.goto(`${BASE_URL}/kos/${encodeURIComponent(initialRoom.id)}`, {
        waitUntil: "networkidle",
      });
      await page2.getByText("Kamar ini sedang penuh. Pilih kamar lain di daftar kos.").waitFor();

      await page2.goto(`${BASE_URL}/login?tab=daftar`, { waitUntil: "networkidle" });
      await page2.getByPlaceholder("Nama lengkap Anda").fill("E2E Penghuni Dua");
      await page2.getByPlaceholder("081234567890").fill("081234567892");
      await page2.getByPlaceholder("nama@email.com").fill(tenant2Email);
      await page2.locator('input[type="password"]').fill(passwordInitial);
      await page2.getByRole("button", { name: "Daftar akun" }).click();
      await page2.waitForURL(/\/dashboard/, { timeout: 15_000 });

      const conflict = await page2.evaluate(async (kosId) => {
        const res = await fetch("/api/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kosId }),
        });
        return { status: res.status, body: await res.json() };
      }, initialRoom.id);
      assert.equal(conflict.status, 409);
      assert.match(String(conflict.body.error), /dipesan oleh calon penghuni lain/i);
    });

    // 9. Batalkan Pesanan
    await runStep("9. Penghuni Batalkan Pesanan & Histori", async () => {
      await page1.goto(`${BASE_URL}/dashboard/pembayaran`, { waitUntil: "networkidle" });
      await Promise.all([
        page1.waitForResponse((r) => r.url().includes("/cancel") && r.status() === 200),
        page1.getByRole("button", { name: "Batalkan pesanan" }).click(),
      ]);
      await page1.getByRole("heading", { name: "Belum ada tagihan" }).waitFor();

      await page1.goto(`${BASE_URL}/dashboard/histori`, { waitUntil: "networkidle" });
      await page1.getByText("Dibatalkan", { exact: true }).first().waitFor();
    });

    // 10. Pesan ulang, tolak file palsu (magic bytes), upload PNG asli & bayar
    await runStep("10. Validasi Magic Bytes & Upload Bukti Transfer", async () => {
      await page1.goto(`${BASE_URL}/kos/${encodeURIComponent(initialRoom.id)}`, {
        waitUntil: "networkidle",
      });
      await page1.getByRole("link", { name: "Pilih & daftar" }).click();
      await page1.waitForURL(/\/dashboard\/pembayaran/, { timeout: 15_000 });
      await page1.getByRole("button", { name: "Saya sudah membayar" }).waitFor();

      // Upload file SVG palsu (.jpg) -> harus ditolak server 400
      await page1.locator("#bukti-transfer").setInputFiles(FAKE_IMAGE_PATH);
      const [badRes] = await Promise.all([
        page1.waitForResponse((r) => r.url().includes("/api/payments/") && r.url().endsWith("/paid")),
        page1.getByRole("button", { name: "Saya sudah membayar" }).click(),
      ]);
      assert.equal(badRes.status(), 400);
      await page1.getByText(/bukan gambar JPG, PNG, atau WebP yang valid/i).waitFor();

      // Upload PNG valid -> pratinjau tampil -> klik Saya sudah membayar
      await page1.locator("#bukti-transfer").setInputFiles(TEST_IMAGE_PATH);
      await page1.locator('img[alt="Pratinjau bukti transfer"]').waitFor();
      const [goodRes] = await Promise.all([
        page1.waitForResponse((r) => r.url().includes("/api/payments/") && r.url().endsWith("/paid")),
        page1.getByRole("button", { name: "Saya sudah membayar" }).click(),
      ]);
      assert.equal(goodRes.status(), 200);
      await page1.getByText("Menunggu konfirmasi pemilik kos").waitFor();
      const proofHref = await page1
        .getByRole("link", { name: "Lihat bukti transfer" })
        .getAttribute("href");
      assert.ok(proofHref && proofHref.startsWith("/uploads/proofs/"));
      const proofRes = await page1.request.get(`${BASE_URL}${proofHref}`);
      assert.equal(proofRes.status(), 200);
    });

    // 11. Ubah Kata Sandi di /dashboard/akun
    await runStep("11. Ubah Kata Sandi Penghuni (/dashboard/akun)", async () => {
      await page1.goto(`${BASE_URL}/dashboard/akun`, { waitUntil: "networkidle" });
      await page1.getByLabel("Kata sandi saat ini").fill(passwordInitial);
      await page1.getByLabel("Kata sandi baru", { exact: true }).fill(passwordChanged);
      await page1.getByLabel("Konfirmasi kata sandi baru").fill(passwordChanged);
      await page1.getByRole("button", { name: "Simpan kata sandi" }).click();
      await page1.getByText("Kata sandi berhasil diperbarui.").waitFor();

      await page1.getByRole("button", { name: "Keluar" }).click();
      await page1.waitForURL(`${BASE_URL}/`);

      await signIn(page1, tenant1Email, passwordChanged);
      await page1.waitForURL(/\/dashboard/);

      await page1.getByRole("button", { name: "Keluar" }).click();
      await page1.waitForURL(`${BASE_URL}/`);
    });

    // 12. Lupa & Reset Kata Sandi
    await runStep("12. Lupa & Reset Kata Sandi (/lupa-sandi -> /reset-sandi)", async () => {
      await page1.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
      await page1.getByRole("link", { name: "Lupa kata sandi?" }).click();
      await page1.waitForURL(/\/lupa-sandi/);
      await page1.getByRole("heading", { name: "Lupa kata sandi" }).waitFor();

      const forgotForm = page1
        .locator("form")
        .filter({ has: page1.getByRole("button", { name: "Kirim tautan reset" }) })
        .first();
      await forgotForm.getByPlaceholder("nama@email.com").fill(tenant1Email);
      await Promise.all([
        page1.waitForResponse((r) => r.url().includes("/api/auth/forgot-password") && r.status() === 200),
        forgotForm.getByRole("button", { name: "Kirim tautan reset" }).click(),
      ]);
      await page1.getByText(/tautan reset kata sandi telah dikirim/i).waitFor();

      const resetUrl = await waitForDevResetUrl(tenant1Email, devServer?.getLogs);
      await page1.goto(resetUrl, { waitUntil: "networkidle" });
      await page1.getByLabel("Kata sandi baru", { exact: true }).fill(passwordReset);
      await page1.getByLabel("Konfirmasi kata sandi baru").fill(passwordReset);
      await page1.getByRole("button", { name: "Simpan kata sandi baru" }).click();
      await page1.getByText(/Kata sandi berhasil diperbarui/i).waitFor();

      await page1.getByRole("link", { name: "Masuk sekarang" }).click();
      await page1.waitForURL(/\/login/);
      await signIn(page1, tenant1Email, passwordReset);
      await page1.waitForURL(/\/dashboard/);

      await page1.getByRole("button", { name: "Keluar" }).click();
      await page1.waitForURL(`${BASE_URL}/`);
    });

    // 13. Login Pemilik (Admin)
    await runStep("13. Login Pemilik -> /admin/dashboard", async () => {
      await signIn(page1, ownerEmail, ownerPassword);
      await page1.waitForURL(/\/admin\/dashboard/, { timeout: 15_000 });
      await page1.getByRole("heading", { name: "Dashboard" }).waitFor();
    });

    // 14. CRUD Kamar + Upload Foto (/admin/manajemenkos)
    await runStep("14. CRUD Kamar & Upload Foto (/admin/manajemenkos)", async () => {
      await page1.goto(`${BASE_URL}/admin/manajemenkos`, { waitUntil: "networkidle" });

      // Tambah kamar E2E-99 dengan foto
      await page1.getByRole("button", { name: "Tambah kamar" }).click();
      await page1.locator("#room-roomNumber").fill(roomNumber99);
      await page1.locator("#room-price").fill("1500000");
      await page1.locator("#room-name").fill("Kamar Uji E2E 99");
      await page1.locator("#room-area").fill("Lantai 2 - Sayap Uji");
      await Promise.all([
        page1.waitForResponse((r) => r.url().includes("/api/admin/uploads/room-photo") && r.status() === 201),
        page1.locator("#add-room-photos").setInputFiles(TEST_IMAGE_PATH),
      ]);
      await Promise.all([
        page1.waitForResponse((r) => r.url().endsWith("/api/admin/rooms") && r.status() === 201),
        page1.getByRole("button", { name: "Simpan kamar" }).click(),
      ]);
      await page1.locator(`table.table-tactile tbody tr:has-text("${roomNumber99}")`).waitFor();

      // Tambah kamar E2E-98 -> Edit status ke Perawatan -> Hapus kamar
      await page1.getByRole("button", { name: "Tambah kamar" }).click();
      await page1.locator("#room-roomNumber").fill(roomNumber98);
      await page1.locator("#room-price").fill("1200000");
      await page1.locator("#room-name").fill("Kamar Uji E2E 98");
      await page1.locator("#room-area").fill("Lantai 2 - Sayap Uji");
      await Promise.all([
        page1.waitForResponse((r) => r.url().endsWith("/api/admin/rooms") && r.status() === 201),
        page1.getByRole("button", { name: "Simpan kamar" }).click(),
      ]);
      const row98 = page1.locator(`table.table-tactile tbody tr:has-text("${roomNumber98}")`);
      await row98.waitFor();

      await row98.getByRole("button", { name: "Edit" }).click();
      await page1.locator("#edit-room-price").fill("1300000");
      await page1.locator("#edit-room-status").selectOption("maintenance");
      await Promise.all([
        page1.waitForResponse((r) => r.url().includes("/api/admin/rooms/") && r.request().method() === "PATCH" && r.status() === 200),
        page1.getByRole("button", { name: "Simpan perubahan" }).click(),
      ]);
      await page1.locator(`table.table-tactile tbody tr:has-text("${roomNumber98}"):has-text("Perawatan")`).waitFor();

      await page1.locator(`table.table-tactile tbody tr:has-text("${roomNumber98}")`).getByRole("button", { name: "Edit" }).click();
      await Promise.all([
        page1.waitForResponse((r) => r.url().includes("/api/admin/rooms/") && r.request().method() === "DELETE" && r.status() === 200),
        page1.getByRole("button", { name: "Hapus kamar" }).click(),
      ]);
      await page1.locator(`table.table-tactile tbody tr:has-text("${roomNumber98}")`).waitFor({ state: "detached" });
    });

    // 15. Tolak Pembayaran (Admin) menggunakan Tenant 2 pada kamar E2E-99
    await runStep("15. Admin Tolak Pembayaran", async () => {
      const room99 = await prisma.room.findUnique({ where: { room_number: roomNumber99 }, select: { id: true } });
      assert.ok(room99);

      await page2.goto(`${BASE_URL}/dashboard?kos=${encodeURIComponent(room99.id)}`, {
        waitUntil: "networkidle",
      });
      await page2.waitForURL(/\/dashboard\/pembayaran/, { timeout: 15_000 });
      await page2.getByRole("button", { name: "Saya sudah membayar" }).waitFor();
      await Promise.all([
        page2.waitForResponse((r) => r.url().includes("/api/payments/") && r.url().endsWith("/paid") && r.status() === 200),
        page2.getByRole("button", { name: "Saya sudah membayar" }).click(),
      ]);
      await page2.getByText("Menunggu konfirmasi pemilik kos").waitFor();

      await page1.goto(`${BASE_URL}/admin/transaksi`, { waitUntil: "networkidle" });
      await page1.locator("#cari-transaksi").fill(tenant2Email);
      const pendingRow2 = page1.locator(`table.table-tactile tbody tr:has-text("${tenant2Email}")`).first();
      await pendingRow2.waitFor();
      await Promise.all([
        page1.waitForResponse((r) => r.url().includes("/reject") && r.status() === 200),
        pendingRow2.getByRole("button", { name: "Tolak" }).click(),
      ]);
      await page1.locator(`table.table-tactile tbody tr:has-text("${tenant2Email}"):has-text("Dibatalkan")`).waitFor();
    });

    // 16. Konfirmasi Pembayaran + Lihat Bukti (/admin/transaksi)
    await runStep("16. Admin Konfirmasi Pembayaran & Lihat Bukti", async () => {
      await page1.locator("#cari-transaksi").fill(tenant1Email);
      const pendingRow1 = page1.locator(`table.table-tactile tbody tr:has-text("${tenant1Email}"):has-text("Menunggu konfirmasi")`).first();
      await pendingRow1.waitFor();
      await pendingRow1.getByRole("link", { name: "Lihat bukti" }).waitFor();
      await Promise.all([
        page1.waitForResponse((r) => r.url().includes("/confirm") && r.status() === 200),
        pendingRow1.getByRole("button", { name: "Konfirmasi" }).click(),
      ]);
      await page1.locator(`table.table-tactile tbody tr:has-text("${tenant1Email}"):has-text("Lunas")`).first().waitFor();
    });

    // 17. Perpanjangan Lebih Awal (End Date Berlanjut)
    await runStep("17. Perpanjangan Sewa Lebih Awal (End Date Berlanjut)", async () => {
      const { context: ctxTenant1, page: pTenant1 } = await createIsolatedPage();

      await signIn(pTenant1, tenant1Email, passwordReset);
      await pTenant1.waitForURL(/\/dashboard/, { timeout: 15_000 });

      await pTenant1.goto(`${BASE_URL}/dashboard/pembayaran`, { waitUntil: "networkidle" });
      await Promise.all([
        pTenant1.waitForResponse((r) => r.url().endsWith("/api/payments") && r.status() === 201),
        pTenant1.getByRole("button", { name: "Bayar perpanjangan" }).click(),
      ]);
      await pTenant1.getByRole("button", { name: "Saya sudah membayar" }).waitFor();
      await Promise.all([
        pTenant1.waitForResponse((r) => r.url().includes("/paid") && r.status() === 200),
        pTenant1.getByRole("button", { name: "Saya sudah membayar" }).click(),
      ]);

      await page1.reload({ waitUntil: "networkidle" });
      await page1.locator("#cari-transaksi").fill(tenant1Email);
      const renewalRow = page1.locator(`table.table-tactile tbody tr:has-text("${tenant1Email}"):has-text("Menunggu konfirmasi")`).first();
      await renewalRow.waitFor();
      await Promise.all([
        page1.waitForResponse((r) => r.url().includes("/confirm") && r.status() === 200),
        renewalRow.getByRole("button", { name: "Konfirmasi" }).click(),
      ]);

      const tenantOrders = await prisma.order.findMany({
        where: { client: { email: tenant1Email }, status: "confirmed" },
        orderBy: { created_at: "asc" },
        select: { start_date: true, end_date: true },
      });
      assert.equal(tenantOrders.length, 2);
      assert.equal(
        tenantOrders[1].start_date.getTime(),
        tenantOrders[0].end_date.getTime(),
        "Order perpanjangan harus dimulai tepat dari end_date order sebelumnya",
      );
      await ctxTenant1.close();
    });

    // 18. Pindah Kamar & Check-out (/admin/penghuni/[id])
    await runStep("18. Pindah Kamar, Check-out, & Proteksi Hapus Kamar Beriwayat", async () => {
      const tenant1 = await prisma.user.findUnique({ where: { email: tenant1Email }, select: { id: true } });
      assert.ok(tenant1);

      await page1.goto(`${BASE_URL}/admin/penghuni/${encodeURIComponent(tenant1.id)}`, {
        waitUntil: "networkidle",
      });

      const roomInput = page1.locator(`#kamar-${tenant1.id}`);
      await roomInput.fill(roomNumber99);
      await Promise.all([
        page1.waitForResponse((r) => r.url().includes(`/api/admin/registrations/${tenant1.id}`) && r.status() === 200),
        page1.getByRole("button", { name: "Simpan" }).click(),
      ]);

      // Verifikasi kamar baru terisi di DB
      const movedRoom99 = await prisma.room.findUnique({ where: { room_number: roomNumber99 }, select: { status: true } });
      assert.equal(movedRoom99?.status, "occupied");

      // Check-out
      await Promise.all([
        page1.waitForResponse((r) => r.url().includes(`/api/admin/registrations/${tenant1.id}/checkout`) && r.status() === 200),
        page1.getByRole("button", { name: "Check-out / Kosongkan kamar" }).click(),
      ]);
      await page1.getByText("Belum pilih kos", { exact: true }).waitFor();
      await page1.getByText("Selesai sewa", { exact: true }).first().waitFor();

      // Verifikasi di /admin/manajemenkos E2E-99 siap huni & tidak bisa dihapus (409)
      await page1.goto(`${BASE_URL}/admin/manajemenkos`, { waitUntil: "networkidle" });
      const row99 = page1.locator(`table.table-tactile tbody tr:has-text("${roomNumber99}"):has-text("Siap huni")`);
      await row99.waitFor();
      await row99.getByRole("button", { name: "Edit" }).click();
      const [delRes] = await Promise.all([
        page1.waitForResponse((r) => r.url().includes("/api/admin/rooms/") && r.request().method() === "DELETE"),
        page1.getByRole("button", { name: "Hapus kamar" }).click(),
      ]);
      assert.equal(delRes.status(), 409);
      await page1.getByText(/sudah memiliki riwayat pesanan/i).waitFor();
      await page1.getByRole("button", { name: "Batal" }).click();
    });

    // 19. Laporan Keuangan, CSV Export & Akun Admin
    await runStep("19. Laporan Keuangan, Unduh CSV & /admin/akun", async () => {
      await page1.goto(`${BASE_URL}/admin/laporan`, { waitUntil: "networkidle" });
      await page1.getByRole("heading", { name: "Laporan keuangan" }).waitFor();
      const exportHref = await page1.getByRole("link", { name: "Unduh CSV" }).getAttribute("href");
      assert.ok(exportHref);
      const csvRes = await page1.request.get(`${BASE_URL}${exportHref}`);
      assert.equal(csvRes.status(), 200);
      assert.match(csvRes.headers()["content-type"] || "", /text\/csv/);
      assert.match(await csvRes.text(), /Kode pembayaran/);

      await page1.goto(`${BASE_URL}/admin/akun`, { waitUntil: "networkidle" });
      await page1.getByRole("heading", { name: "Akun pemilik" }).waitFor();
    });

    assert.equal(pageErrors.length, 0, `Ditemukan pageerror: ${pageErrors.join("; ")}`);
    assert.equal(server5xx.length, 0, `Ditemukan HTTP 5xx: ${server5xx.join("; ")}`);

    await ctx1.close();
    console.log(`\nRINGKASAN E2E: ${results.filter((r) => r.ok).length}/${results.length} LULUS (via ${viaCdp ? "Brave CDP" : "Headless fallback"}), 0 pageerror, 0 HTTP 5xx.`);
  } finally {
    for (const ctx of contexts) {
      await ctx.close().catch(() => {});
    }
    if (browser && !viaCdp) {
      await browser.close().catch(() => {});
    }
    if (devServer) {
      await devServer.stop();
    }

    // Cleanup data uji di database
    const testUsers = await prisma.user.findMany({
      where: { email: { in: [tenant1Email, tenant2Email] } },
      select: { id: true },
    });
    const testUserIds = testUsers.map((u) => u.id);

    const testRooms = await prisma.room.findMany({
      where: { room_number: { in: [roomNumber99, roomNumber98] } },
      select: { id: true },
    });
    const testRoomIds = testRooms.map((r) => r.id);

    if (testUserIds.length > 0 || testRoomIds.length > 0) {
      const testOrders = await prisma.order.findMany({
        where: {
          OR: [
            ...(testUserIds.length > 0 ? [{ client_id: { in: testUserIds } }] : []),
            ...(testRoomIds.length > 0 ? [{ room_id: { in: testRoomIds } }] : []),
          ],
        },
        select: { id: true },
      });
      const testOrderIds = testOrders.map((o) => o.id);

      if (testOrderIds.length > 0) {
        await prisma.payment.deleteMany({ where: { order_id: { in: testOrderIds } } });
        await prisma.order.deleteMany({ where: { id: { in: testOrderIds } } });
      }
      if (testUserIds.length > 0) {
        await prisma.passwordResetToken.deleteMany({ where: { user_id: { in: testUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: testUserIds } } });
      }
      if (testRoomIds.length > 0) {
        await prisma.room.deleteMany({ where: { id: { in: testRoomIds } } });
      }
    }

    // Pastikan status kamar awal tetap available
    await prisma.room
      .update({ where: { id: initialRoom.id }, data: { status: "available" } })
      .catch(() => {});

    // Hapus file uji lokal
    for (const tmp of [TEST_IMAGE_PATH, FAKE_IMAGE_PATH]) {
      fs.rmSync(tmp, { force: true });
    }
    for (const file of listFilesRecursive(uploadsDir)) {
      if (!uploadsBefore.has(file)) {
        fs.rmSync(file, { force: true });
      }
    }

    await prisma.$disconnect();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("E2E GAGAL:", err);
    process.exit(1);
  });
