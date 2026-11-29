# KosanKu

![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?style=flat-square&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)

Aplikasi web manajemen kos yang mencakup katalog kamar, pendaftaran penghuni, pencatatan tagihan transfer bank, verifikasi pembayaran, hingga laporan keuangan bulanan dan tahunan. Frontend dan backend dibangun dalam satu proyek Next.js App Router dengan PostgreSQL dan Prisma 7.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack) & React 19
- **Language:** TypeScript 5
- **Database & ORM:** PostgreSQL & Prisma 7 (`@prisma/adapter-pg`, `pg`)
- **Styling & UI:** Tailwind CSS v4, Radix Colors, Lucide Icons, Motion, Lenis
- **Auth & Security:** Cookie session bertanda tangan HMAC-SHA256, `bcryptjs`, in-memory rate limiting, HTTP security headers
- **Media & Email:** Adapter upload lokal / S3-compatible object storage (Cloudflare R2, Supabase Storage S3, AWS S3) & Resend API
- **Testing & CI:** Node test runner (`tsx --test`), Playwright (`playwright-core`), GitHub Actions

---

## Fitur Utama

### Publik & Calon Penghuni
- Katalog kamar dengan informasi harga bulanan, ukuran kamar, fasilitas, dan status ketersediaan secara real-time.
- Halaman detail kamar (`/kos/[id]`) lengkap dengan galeri foto dan metadata SEO dinamis (`/robots.txt`, `/sitemap.xml`).
- Registrasi dan login dalam satu alur, mendukung semua format email valid serta fitur lupa dan reset kata sandi.
- Proteksi anti double-booking pada kamar yang sudah terisi atau sedang memiliki pesanan aktif.

### Dashboard Penghuni
- Ringkasan kamar aktif, nomor kamar, status tagihan, dan tanggal jatuh tempo berikutnya.
- Halaman pembayaran dengan informasi rekening tujuan, batas waktu bayar (24 jam), upload bukti transfer (JPG/PNG/WebP), tombol konfirmasi bayar, pembatalan tagihan, serta perpanjangan masa sewa.
- Histori seluruh pesanan dan tagihan beserta tautan bukti transfer.
- Halaman akun untuk mengubah kata sandi.

### Dashboard Pemilik (Admin)
- Ringkasan pesanan masuk, status penghuni, konfirmasi atau penolakan pembayaran, serta tautan melihat bukti transfer.
- Manajemen penghuni dan halaman detail per penghuni: pindah nomor kamar (memindahkan relasi order ke kamar tersedia) dan check-out (mengakhiri masa sewa serta mengosongkan kamar).
- Manajemen transaksi dengan filter status pembayaran dan bulan tagihan.
- Laporan keuangan per bulan dan per kamar, perhitungan piutang aktif, serta export CSV (dengan sanitasi formula injection).
- Manajemen kos & kamar (CRUD kamar, upload multi-foto kamar, dan pengaturan status `Siap huni` / `Terisi` / `Perawatan`).

---

## Alur Kerja Utama

1. Calon penghuni memilih kamar yang tersedia dari katalog lalu mendaftar atau masuk ke akun.
2. Sistem membuat pesanan dan tagihan otomatis dengan batas pembayaran 24 jam dan mengunci kamar dari pemesanan ganda.
3. Penghuni melakukan transfer ke rekening tujuan, mengunggah bukti transfer (opsional), lalu menekan **"Saya sudah membayar"**.
4. Pemilik meninjau bukti transfer dan menekan **"Konfirmasi"** (status tagihan menjadi **Lunas** dan kamar berubah menjadi **Terisi**) atau **"Tolak"** (pesanan dibatalkan dan kamar kembali tersedia).
5. Saat masa sewa berakhir, penghuni dapat membayar perpanjangan lebih awal (periode baru melanjutkan `end_date` sebelumnya) atau pemilik dapat melakukan **Check-out** agar kamar kembali berstatus **Siap huni**.

---

## Quick Start

```bash
npm install
cp .env.example .env          # lengkapi DATABASE_URL, SESSION_SECRET, OWNER_*, BANK_*
npx prisma migrate deploy     # terapkan migrasi database
npm run db:seed               # buat akun pemilik dan data kamar awal
npm run dev                   # jalankan server dev di http://localhost:3000
```

Untuk menjalankan build produksi secara lokal:

```bash
npm run build && npm start
```

> Pada mode produksi, `SESSION_SECRET` dan ketiga variabel `BANK_*` wajib diisi; tanpa konfigurasi tersebut, proses autentikasi dan halaman pembayaran akan menolak request dengan pesan error yang jelas.

---

## Environment Variables

Salin `.env.example` menjadi `.env`. Berikut ringkasan variabel yang digunakan:

| Kelompok | Variabel | Keterangan |
| :--- | :--- | :--- |
| **Database** | `DATABASE_URL`, `PG_POOL_MAX` | Koneksi PostgreSQL dan batas pool koneksi (default `10`). |
| **Auth & Seeder** | `SESSION_SECRET`, `OWNER_EMAIL`, `OWNER_PASSWORD`, `OWNER_NAME`, `OWNER_PHONE` | Kunci HMAC cookie sesi (wajib di produksi) serta akun pemilik awal untuk `npm run db:seed`. |
| **Pembayaran** | `BANK_NAME`, `BANK_ACCOUNT_NUMBER`, `BANK_ACCOUNT_NAME` | Rekening tujuan transfer yang ditampilkan ke penghuni (wajib di produksi). |
| **Object Storage** | `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_URL` | Storage S3-compatible untuk foto kamar dan bukti transfer. Wajib di produksi; di development jika kosong file disimpan di `public/uploads/`. |
| **Email** | `RESEND_API_KEY`, `EMAIL_FROM` | Pengiriman email reset kata sandi lewat Resend. Wajib di produksi; di development jika kosong tautan reset dicetak di log server. |
| **Situs & Kontak** | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_CONTACT_ADDRESS` | URL canonical untuk SEO/tautan reset, nama brand, dan informasi kontak di footer. |

---

## Testing & Code Quality

```bash
npm run typecheck   # pengecekan tipe TypeScript (tsc --noEmit)
npm run lint        # pemeriksaan ESLint
npm test            # unit test (status, session, validasi/keamanan, rate-limit, format)
npm run test:e2e    # tes E2E browser otomatis (menjalankan next dev & membersihkan data uji)
```

- `npm run test:e2e` otomatis menjalankan `next dev`, membaca tautan reset sandi dev dari log server di memori, menguji 19 skenario end-to-end melalui Playwright (Brave/Chromium), lalu menghapus seluruh data uji dan file sementara setelah selesai.
- Pastikan tidak ada proses `npm run dev` lain yang sedang berjalan ketika menjalankan `npm run test:e2e` (atau arahkan secara manual dengan `E2E_BASE_URL` dan `E2E_DEV_LOG`).

---

## Role & Halaman

| Halaman | Role | Deskripsi |
| :--- | :--- | :--- |
| `/` | Umum | Landing page, ringkasan fitur, dan katalog kamar |
| `/kos/[id]` | Umum | Detail kamar, galeri foto, fasilitas, dan tombol pendaftaran |
| `/login` | Umum | Masuk atau daftar akun; pemilik diarahkan ke `/admin/dashboard` |
| `/lupa-sandi` | Umum | Formulir permintaan tautan reset kata sandi |
| `/reset-sandi` | Umum | Pengaturan ulang kata sandi menggunakan token |
| `/dashboard` | Penghuni | Informasi kamar aktif, status pembayaran, dan jatuh tempo |
| `/dashboard/pembayaran` | Penghuni | Rekening transfer, upload bukti, konfirmasi bayar, batalkan pesanan, perpanjangan |
| `/dashboard/histori` | Penghuni | Riwayat seluruh pesanan dan tagihan |
| `/dashboard/akun` | Penghuni | Profil akun dan ubah kata sandi |
| `/admin/dashboard` | Pemilik | Ringkasan pesanan masuk, status penghuni, dan konfirmasi/tolak cepat |
| `/admin/penghuni` | Pemilik | Daftar penghuni dengan pencarian dan filter status |
| `/admin/penghuni/[id]` | Pemilik | Detail penghuni, pindah kamar, check-out, dan riwayat tagihan |
| `/admin/transaksi` | Pemilik | Seluruh transaksi dengan filter status/bulan, lihat bukti, dan verifikasi |
| `/admin/laporan` | Pemilik | Rekap pendapatan bulanan/per kamar, piutang, dan export CSV (`?tahun=YYYY`) |
| `/admin/manajemenkos` | Pemilik | Okupansi, tambah/edit/hapus kamar, dan upload foto kamar |
| `/admin/akun` | Pemilik | Profil pemilik dan ubah kata sandi |

---

## API Endpoints

```text
POST   /api/auth/register                   { name, phone, email, password }        rate limit 10/jam per IP
POST   /api/auth/login                      { email, password }                      rate limit 5 gagal/15 menit
POST   /api/auth/logout
GET    /api/auth/me
POST   /api/auth/change-password            { currentPassword, newPassword }         authenticated
POST   /api/auth/forgot-password            { email }                                rate limit 5/jam per IP & email
POST   /api/auth/reset-password             { token, newPassword }                   rate limit 5/jam per IP
POST   /api/payments                        { kosId }                                penghuni
POST   /api/payments/:id/paid               [multipart: file?]                       penghuni, tagihan sendiri
POST   /api/payments/:id/cancel                                                      penghuni, batalkan tagihan aktif
POST   /api/admin/payments/:id/confirm                                               pemilik
POST   /api/admin/payments/:id/reject                                                pemilik, tolak konfirmasi bayar
PATCH  /api/admin/registrations/:id         { roomNumber }                           pemilik, pindah ke kamar tersedia
POST   /api/admin/registrations/:id/checkout                                         pemilik, akhiri sewa & kosongkan kamar
POST   /api/admin/rooms                     { roomNumber, name, area, price, ... }   pemilik
PATCH  /api/admin/rooms/:id                 { roomNumber, name, price, status, ... } pemilik
DELETE /api/admin/rooms/:id                                                          pemilik, jika belum ada riwayat order
POST   /api/admin/uploads/room-photo        multipart: file                          pemilik, upload foto kamar
GET    /api/admin/laporan/export?tahun=YYYY                                          pemilik, export CSV
GET    /api/health                                                                   health check aplikasi & koneksi DB
```

---

## Project Structure

```text
app/                      halaman App Router dan Route Handlers (app/api)
components/
  ui/                     komponen dasar: EmptyState, StatCard, Section, CopyButton, Segmented, status
  layout/AppShell.tsx     shell navigasi area penghuni
  admin/AdminSidebar.tsx  sidebar navigasi area pemilik
  admin/, dashboard/, auth/   komponen tampilan per area
lib/
  services/               logika bisnis per domain (auth, payment, room, dashboard, tenant, transaction, report)
  status.ts               sumber tunggal penurunan status tagihan dan penghuni
  csv.ts                  helper sanitasi dan format CSV
  storage.ts              adapter upload gambar (lokal dev / S3-compatible di produksi)
  email.ts                pengirim email reset kata sandi (Resend / log dev)
  rate-limit.ts           pembatas percobaan request (in-memory)
  auth.ts, session.ts     autentikasi dan token sesi HMAC
  site.ts, payment.ts     konfigurasi situs dan rekening tujuan dari env
  validation.ts, errors.ts, mappers.ts, types.ts, prisma.ts
  client/http.ts          helper fetch untuk komponen client
prisma/
  schema.prisma, migrations/, seed.ts, seed-data/kos.json
tests/                    unit test berbasis node:test + tsx
scripts/                  skrip E2E browser Playwright (e2e-browser.ts)
.github/workflows/        pipeline CI GitHub Actions
```

Design token dan resep komponen UI (`ink-1..12`, `.btn`, `.field`, `.badge`, `.table-tactile`) didefinisikan di [app/globals.css](app/globals.css).

---

## Deployment (Vercel + Neon / Supabase)

1. **Siapkan Layanan Eksternal**
   - **Database:** PostgreSQL managed di Neon atau Supabase dengan SSL dan automated daily backup aktif.
   - **Object Storage:** Bucket S3-compatible (Cloudflare R2 atau Supabase Storage S3) dengan public access untuk foto kamar dan bukti transfer.
   - **Email:** Akun Resend dengan domain pengirim terverifikasi (`EMAIL_FROM`).
2. **Konfigurasi Environment Variables di Vercel**
   - Isi seluruh variabel produksi dari `.env.example` (`DATABASE_URL`, `SESSION_SECRET` dari `openssl rand -base64 32`, `BANK_*`, `STORAGE_*`, `RESEND_API_KEY`, `EMAIL_FROM`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_CONTACT_*`).
3. **Migrasi & Akun Pemilik**
   - Jalankan `npx prisma migrate deploy` pada database produksi sebelum traffic dibuka.
   - Siapkan akun pemilik produksi (`role: owner`) dengan kata sandi kuat, lalu input data kamar asli langsung melalui `/admin/manajemenkos`.
4. **Monitoring**
   - Arahkan uptime monitor ke `GET https://<domain-produksi>/api/health` untuk memantau status aplikasi dan konektivitas database (HTTP `200`, `database: "ok"`).

---

## Catatan Teknis

- **Rate Limiting:** Implementasi di [lib/rate-limit.ts](lib/rate-limit.ts) masih memakai memori per proses. Untuk deployment multi-instance atau serverless dengan trafik tinggi, disarankan menggantinya ke shared store seperti Upstash Redis.
- **Asset Foto Seed:** Path foto contoh di `prisma/seed-data/kos.json` (`/images/kamar-*.jpg`) belum tersedia secara bawaan di `public/images/`; kamar tanpa foto akan menampilkan placeholder hingga foto diunggah lewat `/admin/manajemenkos`.
