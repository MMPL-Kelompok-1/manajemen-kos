# KosanKu

Aplikasi pencarian, pendaftaran, dan pembayaran kos. Frontend dan backend dalam satu proyek Next.js 16 (App Router), data di PostgreSQL lewat Prisma 7.

## Menjalankan

```bash
npm install
cp .env.example .env          # isi DATABASE_URL, SESSION_SECRET, OWNER_PASSWORD, BANK_*
npx prisma migrate deploy     # terapkan skema
npm run db:seed               # buat akun pemilik dan kamar contoh
npm run dev                   # http://localhost:3000
```

Mode produksi: `npm run build && npm start`. Di produksi `SESSION_SECRET` dan ketiga variabel `BANK_*` wajib diisi; tanpa itu login dan halaman pembayaran akan gagal dengan pesan yang jelas.

## Pengujian & Kualitas Kode

```bash
npm run typecheck   # pemeriksaan TypeScript (tsc --noEmit)
npm run lint        # ESLint
npm test            # unit test logika bisnis, sesi, validasi, rate-limit, format
npm run test:e2e    # tes E2E browser otomatis (menjalankan next dev & membersihkan data uji)
```

## Peran dan halaman

| Halaman | Untuk | Isi |
| --- | --- | --- |
| `/` | Umum | Daftar kos, harga, fasilitas |
| `/kos/[id]` | Umum | Detail kamar dan tombol daftar |
| `/login` | Semua | Masuk atau daftar; pemilik diarahkan ke dashboard admin |
| `/lupa-sandi` | Semua | Meminta tautan reset kata sandi via email |
| `/reset-sandi` | Semua | Mengatur ulang kata sandi menggunakan token reset |
| `/dashboard` | Penghuni | Kamar, status tagihan, jatuh tempo |
| `/dashboard/pembayaran` | Penghuni | Rekening tujuan, unggah bukti & "Saya sudah membayar", batalkan, perpanjangan |
| `/dashboard/histori` | Penghuni | Riwayat pesanan dan tagihan |
| `/dashboard/akun` | Penghuni | Profil dan ubah kata sandi |
| `/admin/dashboard` | Pemilik | Pesanan masuk, daftar penghuni, konfirmasi/tolak pembayaran |
| `/admin/penghuni` | Pemilik | Daftar penghuni, filter status, konfirmasi/tolak cepat |
| `/admin/penghuni/[id]` | Pemilik | Detail penghuni, pindah kamar, check-out, riwayat pesanan dan tagihan |
| `/admin/transaksi` | Pemilik | Semua tagihan, filter status/bulan, konfirmasi/tolak transfer & lihat bukti |
| `/admin/laporan` | Pemilik | Pendapatan per bulan dan per kamar, piutang, unduh CSV (`?tahun=YYYY`) |
| `/admin/manajemenkos` | Pemilik | Kamar, okupansi, tambah/edit/hapus kamar & unggah foto |
| `/admin/akun` | Pemilik | Profil pemilik dan ubah kata sandi |

Alur: pilih kamar, daftar atau masuk, tagihan dibuat otomatis (berlaku 24 jam), transfer, tekan "Saya sudah membayar", pemilik mengonfirmasi, status menjadi lunas dan kamar terisi.

## API

```
POST   /api/auth/register                 { name, phone, email, password }   batas 10/jam per IP
POST   /api/auth/login                    { email, password }                 batas 5 gagal/15 menit
POST   /api/auth/logout
GET    /api/auth/me
POST   /api/auth/change-password          { currentPassword, newPassword }   terautentikasi
POST   /api/auth/forgot-password          { email }                          batas 5/jam per IP & email
POST   /api/auth/reset-password           { token, newPassword }             batas 5/jam per IP
POST   /api/payments                      { kosId }                          penghuni
POST   /api/payments/:id/paid             [multipart: file?]                 penghuni, tagihan sendiri
POST   /api/payments/:id/cancel                                              penghuni, batalkan tagihan belum dibayar
POST   /api/admin/payments/:id/confirm                                       pemilik
POST   /api/admin/payments/:id/reject                                        pemilik, tolak konfirmasi bayar
PATCH  /api/admin/registrations/:id       { roomNumber }                     pemilik, pindah kamar penghuni ke nomor kamar tersedia
POST   /api/admin/registrations/:id/checkout                                 pemilik, akhiri masa sewa & kosongkan kamar
POST   /api/admin/rooms                   { roomNumber, name, area, price, ... } pemilik
PATCH  /api/admin/rooms/:id               { roomNumber, name, area, price, status, photos, ... } pemilik
DELETE /api/admin/rooms/:id                                                  pemilik, bila belum ada riwayat pesanan
POST   /api/admin/uploads/room-photo      multipart: file                    pemilik, unggah foto kamar
GET    /api/admin/laporan/export?tahun=YYYY                                  pemilik, CSV
GET    /api/health                                                           status aplikasi & koneksi DB
```

## Struktur

```
app/                    route (halaman dan app/api)
components/
  ui/                   komponen dasar: EmptyState, StatCard, Section, CopyButton, Segmented, status
  layout/AppShell.tsx   shell area penghuni
  admin/AdminSidebar.tsx sidebar area pemilik
  admin/, dashboard/, auth/   tampilan per area
lib/
  services/             logika bisnis per domain: auth, payment, room, dashboard, tenant, transaction, report
  status.ts             satu sumber turunan status tagihan dan penghuni
  validation.ts, errors.ts, mappers.ts, types.ts
  data.ts               re-export untuk kompatibilitas
  auth.ts, session.ts   sesi cookie bertanda HMAC
  rate-limit.ts         pembatas percobaan (per proses)
  storage.ts            adapter unggah gambar (lokal dev / S3-compatible di prod)
  email.ts              pengirim email reset kata sandi (Resend / log dev)
  site.ts               konfigurasi nama situs, URL, dan kontak dari env
  payment.ts            rekening tujuan dari env
  client/http.ts        helper fetch untuk komponen client
prisma/
  schema.prisma, migrations/, seed.ts, seed-data/kos.json
```

Desain memakai token di `app/globals.css` (skala `ink-1..12`, permukaan, bayangan, resep `.btn`, `.field`, `.badge`, `.table-tactile`). Gunakan resep itu, jangan warna atau ukuran lepas.

## Catatan

- Pembatas percobaan auth disimpan di memori proses. Untuk deployment multi-instance atau serverless (mis. Vercel), ganti dengan penyimpanan bersama (misalnya Upstash Redis).
- Di produksi, variabel `STORAGE_*` (S3/R2/Supabase S3) dan `RESEND_API_KEY` + `EMAIL_FROM` wajib diatur untuk fitur unggah foto/bukti transfer dan lupa kata sandi.
- Kontak situs & footer diatur lewat `NEXT_PUBLIC_CONTACT_*` dan `NEXT_PUBLIC_APP_URL` di `.env`.
- Foto kamar dari seed (`/images/kamar-*.jpg`) belum ada di `public/images/`; kamar tanpa foto menampilkan placeholder, atau pemilik dapat mengunggah foto langsung dari `/admin/manajemenkos`.

## Deploy Produksi (Vercel + Neon/Supabase)

1. **Siapkan PostgreSQL & Object Storage**
   - Buat database PostgreSQL di Neon/Supabase (aktifkan SSL dan *automated daily backup*).
   - Siapkan bucket S3-compatible (Cloudflare R2 atau Supabase Storage S3) dengan akses publik untuk folder foto kamar dan bukti transfer.
   - Siapkan akun Resend + domain pengirim terverifikasi (`EMAIL_FROM`) untuk email reset kata sandi.
2. **Atur Environment Variables di Vercel**
   - Wajib inti: `DATABASE_URL`, `SESSION_SECRET` (`openssl rand -base64 32`), `BANK_NAME`, `BANK_ACCOUNT_NUMBER`, `BANK_ACCOUNT_NAME`.
   - Wajib media & email: `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_URL`, `RESEND_API_KEY`, `EMAIL_FROM`.
   - Situs & kontak: `NEXT_PUBLIC_APP_URL` (`https://domain-anda.com`), `NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_CONTACT_ADDRESS`.
3. **Migrasi & Akun Pemilik Produksi**
   - Jalankan `npx prisma migrate deploy` ke database produksi (atau jalankan sebagai bagian dari release step).
   - Buat akun pemilik produksi menggunakan password kuat (`OWNER_EMAIL`, `OWNER_PASSWORD`) tanpa memasukkan data kamar dummy jika data kamar akan diinput langsung lewat `/admin/manajemenkos`.
4. **Monitoring**
   - Pasang uptime monitor (UptimeRobot / Better Stack) ke `GET https://domain-anda.com/api/health` (harus mengembalikan HTTP `200` dengan `database: "ok"`).
