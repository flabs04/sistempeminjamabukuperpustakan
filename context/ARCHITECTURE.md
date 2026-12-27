# Arsitektur

## 1. Gambaran

```mermaid
flowchart LR
  P[Petugas: browser + scanner] -->|HTTPS| C[Caddy]
  U[Pengunjung: katalog publik] -->|HTTPS| C
  C --> N[web: Next.js]
  N --> D[(PostgreSQL)]
  W[worker: Node.js + Baileys] --> D
  W <-->|WebSocket| WA[WhatsApp]
  A[HP anggota] <--> WA
  W --> S[(Volume sesi WA: SQLite)]
  N --> F[(Volume unggahan)]
```

Satu repo, satu bahasa, dua proses:

- **web**: aplikasi Next.js, berisi UI, API, autentikasi, dan semua aturan bisnis.
- **worker**: proses Node.js kecil untuk sambungan WhatsApp dan tugas terjadwal.

**Kenapa worker dipisah dari Next.js?** Library WhatsApp non-official butuh koneksi yang hidup terus. Di dalam Next.js, koneksi itu putus tiap deploy dan bisa terbuka dobel. Worker memakai kode `server/` yang sama, jadi aturan bisnis tidak ditulis dua kali.

**Akibatnya, hosting serverless (misalnya Vercel) saja tidak cukup.** Target deploy adalah satu VPS dengan Docker Compose.

## 2. Teknologi

| Bagian | Pilihan | Alasan |
|---|---|---|
| Dasar UI | Template Chronicle 3.0.0 (`shadcnstore/shadcn-dashboard-landing-template`, commit `89c1565`, MIT) | Permintaan pemilik |
| Framework | Next.js 16.4 App Router, React 19.3, TypeScript 6 | Bawaan template |
| UI | Tailwind 4, shadcn/ui di atas **Base UI** (bukan Radix) | Bawaan template |
| Data klien | TanStack Query 5, TanStack Table 9, nuqs | Bawaan template |
| Form | React Hook Form + Zod 4 | Bawaan template |
| Database | PostgreSQL 17 (produksi); minimal 16 | Transaksi, partial unique index, pencarian trigram |
| ORM | Drizzle 0.45 | SQL terlihat jelas, didukung Better Auth |
| Auth | Better Auth 1.7 | Sesi di database sendiri |
| WhatsApp | Baileys 7.3 (`baileys`, non-official) | Tanpa browser, lebih ringan dari whatsapp-web.js yang butuh Puppeteer |
| Scan kamera | `barcode-detector` 3.2 | API standar `BarcodeDetector` untuk semua browser |
| Cetak barcode | `bwip-js` 4 | Code 128 dan QR |
| Test | Vitest; Playwright untuk alur utama | Vitest bawaan template |
| Paket | pnpm 10, Node 24 | Bawaan template |

Antrean pesan memakai tabel PostgreSQL, tanpa Redis. Pembaruan chat memakai polling 5 detik, tanpa WebSocket. Keduanya cukup untuk skala di PRD.

## 3. Struktur folder

```text
app/
  (auth)/sign-in/          Login petugas
  (public)/                Beranda dan katalog publik
  (shell)/                 Dashboard (butuh login)
  api/                     Route handler
components/ui/             shadcn/ui
config/                    Merek, navigasi, tema
features/<fitur>/          Layar dan komponen per fitur
kit/                       Dashboard Kit bawaan template
lib/                       Utilitas untuk klien dan server
server/                    Hanya server
  db/schema.ts             Skema Drizzle
  db/migrations/           Migrasi SQL
  services/                Aturan bisnis: loans.ts, fines.ts, ...
  auth.ts                  Konfigurasi Better Auth
  session.ts               Pengguna yang sedang login
  api.ts                   Pembungkus route: origin, sesi, peran, validasi, error
  cli/                     Perintah terminal, misalnya membuat admin
tests/                     Test integrasi dengan PostgreSQL
worker/
  index.ts                 Mulai, heartbeat, berhenti rapi
  whatsapp.ts              Satu-satunya file yang mengimpor Baileys
  outbox.ts                Pengiriman pesan
  assistant.ts             Perintah asisten
  jobs.ts                  Tugas harian
context/                   Dokumen ini
```

**Arah ketergantungan:** `app` → `features` → `kit`/`components`. Route handler dan `worker` → `server/services` → `server/db`. `features` tidak boleh mengimpor `server`.

## 4. Pemetaan template

| Halaman template | Menjadi | Rute |
|---|---|---|
| Overview | Ringkasan | `/dashboard` |
| Analytics | Laporan | `/dashboard/reports` |
| Users (daftar dan detail) | Anggota | `/dashboard/members`, `/dashboard/members/[id]` |
| Users (pola yang sama) | Buku, Peminjaman, Denda, Reservasi | `/dashboard/books`, `/loans`, `/fines`, `/reservations` |
| Chat | Chat WhatsApp | `/dashboard/chat` |
| Calendar | Jatuh tempo dan hari libur | `/dashboard/calendar` |
| Notifications | Notifikasi | `/dashboard/notifications` |
| Settings | Pengaturan, Aturan, Pengguna, WhatsApp | `/dashboard/settings/*` |
| Landing | Beranda publik | `/` |
| Sign in, Forgot password (varian 1) | Login petugas | `/sign-in`, `/forgot-password` |
| *Baru* | Meja sirkulasi | `/dashboard/circulation` |
| *Baru* | Katalog publik | `/catalog`, `/catalog/[id]` |
| *Baru* | Stock opname, Buku tamu, Cetak label | `/dashboard/stock-opname`, `/visits`, `/labels` |

**Dihapus:** Mail, Tasks, Pricing, Sign up, varian auth 2 dan 3, `features/demo`, `*.demo.tsx`, `*.further.tsx`, `nextjs-version`, `vite-version`, dan workflow demo.

**Wajib diubah dari bawaan template:**

1. `lib/clock.ts`: `DEMO_NOW` menjadi `null`. Kalau tidak, aplikasi mengira hari ini selalu 20 Oktober 2026.
2. `kit/auth/auth-client.ts`: versi demo menerima login apa pun yang formatnya benar. Ganti dengan Better Auth.
3. `lib/data.ts`: adapter memori diganti adapter HTTP. Data demo hilang saat halaman dimuat ulang.
4. `kit/data/format.ts`: default `en-US`/USD dan nilai uang dibagi 100. Rupiah memakai `formatRupiah` di `lib/format.ts`.
5. Teks UI Inggris, termasuk yang tertanam di `kit/`, diterjemahkan, dan `<html lang="id">`. Setelah itu `pnpm kit:check` akan gagal, jadi hapus dari CI.
6. Pertahankan file `LICENSE` milik template.

## 5. API

Layar template memakai kontrak `DataAdapter` (`list`, `get`, `create`, `update`, `remove`, `action`). Adapter HTTP memetakannya sebagai berikut:

| Metode | HTTP |
|---|---|
| `list` | `GET /api/books?page=1&pageSize=20&q=laskar&sort=-createdAt&status=available` |
| `get` | `GET /api/books/:id` |
| `create` | `POST /api/books` |
| `update` | `PATCH /api/books/:id` |
| `remove` | `DELETE /api/books/:id` |
| `action` | `POST /api/loans/checkout` |

Respons daftar mengikuti `ListResult`: `{ rows, total, page, pageSize, pageCount }`. `pageSize` maksimal 100, kecuali ekspor CSV yang memakai endpoint sendiri.

### Aksi utama

| Endpoint | Isi permintaan | Peran |
|---|---|---|
| `GET /api/scan/:code` | – | Petugas |
| `POST /api/loans/checkout` | `{ checkoutId, memberId, copyIds[] }` | Petugas |
| `POST /api/loans/return` | `{ barcode, condition, damageFee? }` | Petugas |
| `POST /api/loans/:id/renew` | `{ dueOn }` (jatuh tempo yang terlihat) | Petugas |
| `POST /api/loans/:id/mark-lost` | `{ fee }` | Petugas |
| `POST /api/reservations` | `{ bookId, memberId }` | Petugas |
| `POST /api/fines/:id/payments` | `{ paymentId, amount, method }` | Petugas |
| `POST /api/fines/:id/corrections` | `{ paymentId, amount, method, note }` | Admin |
| `GET /api/summary/badges` | – | Petugas |
| `GET /api/audit` | – | Admin |
| `POST /api/fines/:id/waive` | `{ reason }` | Admin |
| `POST /api/conversations/:id/messages` | `{ messageId, body }` | Petugas |
| `POST /api/conversations/:id/mode` | `{ mode }` | Petugas |
| `POST /api/whatsapp/connect`, `/disconnect`, `/pause`, `/resume` | – | Admin |
| `GET /api/public/books` | – | Publik, dibatasi per IP |
| `GET /api/health` | – | Publik, tanpa detail |

### Format error

```json
{ "error": { "code": "LOAN_LIMIT_REACHED", "message": "Batas pinjam 3 buku sudah tercapai.", "fields": {} } }
```

| HTTP | Kode |
|---|---|
| 400 | `VALIDATION_ERROR` |
| 401 / 403 | `UNAUTHENTICATED` / `FORBIDDEN` |
| 404 | `NOT_FOUND`, `BARCODE_UNKNOWN` |
| 409 | `COPY_NOT_AVAILABLE`, `ALREADY_RETURNED`, `ALREADY_RENEWED`, `CHECKOUT_CONFLICT`, `RESERVATION_EXISTS` |
| 422 | `MEMBER_INACTIVE`, `MEMBER_EXPIRED`, `LOAN_LIMIT_REACHED`, `HAS_OVERDUE`, `FINE_LIMIT_REACHED`, `RENEWAL_NOT_ALLOWED` |
| 429 | `RATE_LIMITED` |

## 6. Scan barcode

| Kode | Pola | Arti |
|---|---|---|
| Eksemplar | `BK` + 6 digit atau lebih, Code 128 | Satu buku fisik |
| Anggota | `AG` + 6 digit atau lebih, Code 128 | Satu anggota |
| ISBN | 13 digit berawalan 978/979, EAN-13 | Judul buku |

```mermaid
flowchart TD
  S[Scanner USB / kamera / ketik] --> N[Rapikan: trim, huruf besar]
  N --> K{Pola?}
  K -->|AG| M[Pilih anggota]
  K -->|BK| B[Cari eksemplar]
  K -->|ISBN| I[Cari judul]
  K -->|lain| X[Kode tidak dikenal]
  I --> J[Di sirkulasi: minta scan label BK]
```

- **Scanner USB** bertindak seperti keyboard yang diakhiri Enter. Meja sirkulasi punya satu input yang selalu fokus, kecuali saat dialog terbuka.
- **Kamera** hanya jalan di HTTPS atau `localhost`. Minta izin saat tombol ditekan, hentikan kamera saat panel ditutup.
- File WASM `barcode-detector` disajikan dari server sendiri, bukan CDN.
- Scan kode yang sama dalam 2 detik diabaikan. Hasil sukses dan gagal dibedakan dengan warna, teks, dan bunyi.
- Pola hanya menentukan jenis kode. Keputusan tetap dari database.

## 7. Alur penting

### Pinjam

Semua langkah dalam satu transaksi database:

1. Bila `checkoutId` sudah ada, kembalikan hasil sebelumnya (aman saat tombol tertekan dua kali).
2. Kunci baris anggota (`FOR UPDATE`), lalu eksemplar berurutan menurut `id` agar tidak deadlock.
3. Periksa BR-1 sampai BR-4.
4. Buat baris `loan`, dengan jatuh tempo dan tarif denda dikunci.
5. Ubah status eksemplar menjadi `on_loan`. Bila dari reservasi, tutup menjadi `fulfilled`.
6. Tulis `audit_log`.

Kalau dua petugas meminjamkan eksemplar yang sama bersamaan, index `loan_one_active_per_copy` menolak yang kedua.

### Kembali

1. Cari pinjaman aktif dari barcode, kunci barisnya.
2. Tandai `returned`, hitung denda (BR-6, BR-7), buat `fine` bila lebih dari 0.
3. Bila rusak: buat denda `damaged`, status eksemplar `maintenance`.
4. Bila ada antrean: status `on_hold`, reservasi pertama menjadi `ready`, dan masukkan pesan WhatsApp ke antrean.
5. Bila tidak ada: status `available`.

### Kirim WhatsApp

```mermaid
sequenceDiagram
  participant S as Service / Dashboard
  participant D as PostgreSQL
  participant W as Worker
  participant A as WhatsApp
  S->>D: INSERT message (queued)
  W->>D: Ambil 1 pesan (FOR UPDATE SKIP LOCKED), ubah ke sending
  W->>A: Kirim
  A-->>W: ID pesan
  W->>D: sent + wa_message_id
  A-->>W: Tanda terima
  W->>D: delivered / read
```

- Kalau worker mati saat pesan berstatus `sending`, tidak diketahui apakah pesan sudah terkirim. Saat hidup lagi, pesan itu ditandai `failed` dan **tidak** dikirim ulang otomatis; petugas yang memutuskan.
- Kegagalan sebelum pesan terkirim (misalnya koneksi putus) dicoba lagi maksimal 3 kali.
- Pesan yang lewat `expires_at` dibatalkan, supaya pengingat kemarin tidak terkirim hari ini.

## 8. WhatsApp non-official (Baileys)

**Aturan pengiriman.** Angka ini nilai awal yang hati-hati, bukan batas resmi WhatsApp:

| Aturan | Nilai awal |
|---|---|
| Pesan otomatis | Hanya anggota dengan `wa_opt_in_at` terisi |
| Jam kirim otomatis | 08.00–17.00 WIB |
| Batas otomatis harian | 100 pesan; mulai 20/hari pada minggu pertama |
| Jeda antar pesan otomatis | Acak 20–60 detik |
| Balasan petugas dan asisten | Diutamakan, jeda 1–3 detik, tidak terkena jam dan batas harian |
| Broadcast atau impor kontak massal | Tidak disediakan |

**Sesi**

- Simpan dengan `useSqliteAuthState` bawaan Baileys di volume khusus worker. Jangan memakai `useMultiFileAuthState`.
- File sesi setara akses penuh ke akun WhatsApp: jangan masuk git, log, atau unggahan, dan enkripsi backup-nya.
- Hanya **satu** worker boleh berjalan. Worker mengambil PostgreSQL advisory lock saat mulai dan berhenti bila gagal mendapatkannya.
- QR disimpan sementara di `wa_status.qr`, hanya bisa dibaca admin, dan dihapus begitu tersambung.
- Terputus: sambung ulang dengan jeda bertahap sampai 5 menit. Status `logged_out`: berhenti, beri notifikasi, minta scan QR baru.

**Identitas pengirim.** Baileys 7 dapat memberi alamat berbentuk LID (`...@lid`), yang **bukan** nomor telepon. Ambil nomor dari `key.remoteJidAlt` atau `lidMapping.getPNForLID`. Bila nomor tidak diketahui, perlakukan sebagai pengirim tak dikenal dan jangan tampilkan data anggota.

**Pesan masuk.** Abaikan grup, status, dan siaran. Pesan yang dikirim dari HP perpustakaan (`fromMe`) dicatat sebagai pesan keluar dan mengubah chat ke mode `human`. Cegah duplikat dengan `UNIQUE (conversation_id, wa_message_id)`.

**Dependensi.** Pakai paket `baileys` dari WhiskeySockets dengan versi dikunci persis. Jangan memakai fork atau paket "anti-ban": paket semacam itu pernah dilaporkan mencuri sesi.

## 9. Tugas terjadwal

Worker memeriksa setiap menit dan menjalankan tugas yang waktunya tiba (WIB).

| Tugas | Jadwal | Aman diulang karena |
|---|---|---|
| Pengingat jatuh tempo dan telat | Harian 08.00 | `dedupe_key` unik |
| Reservasi kedaluwarsa, geser antrean | Harian 00.10 | Hanya memproses status `ready` |
| Hapus isi chat > 12 bulan, sesi login basi | Harian 02.00 | Penghapusan bisa diulang |

Status telat **tidak disimpan**, melainkan dihitung dari `due_on < hari ini`, jadi tidak pernah basi.

## 10. Keamanan

- Pendaftaran publik dimatikan. Admin membuat akun petugas; admin pertama dibuat lewat perintah CLI.
- Setiap route handler memeriksa sesi dan peran di server. Menyembunyikan menu bukan pengamanan.
- Semua input divalidasi Zod. Kolom urut dan filter memakai daftar yang diizinkan.
- Cookie `HttpOnly`, `Secure`, `SameSite=Lax`. Permintaan yang mengubah data memeriksa `Origin`.
- Rate limit pada login dan katalog publik.
- Unggahan: hanya JPEG/PNG/WebP, maksimal 2 MB, jenis dicek dari isi file, nama file dibuat server.
- Isi chat selalu dirender sebagai teks, tidak pernah sebagai HTML.
- Sel CSV yang berawalan `=`, `+`, `-`, atau `@` dinetralkan saat ekspor.
- Log tidak memuat isi chat, nomor lengkap, token, atau QR.

### Variabel lingkungan

| Nama | Dipakai | Keterangan |
|---|---|---|
| `DATABASE_URL` | web, worker | Rahasia |
| `BETTER_AUTH_SECRET` | web | Rahasia, minimal 32 karakter acak |
| `BETTER_AUTH_URL` | web | Alamat publik |
| `UPLOAD_DIR` | web | Volume unggahan |
| `WA_SESSION_PATH` | worker | Volume sesi |
| `TZ` | web, worker | `Asia/Jakarta` |

## 11. Deploy dan operasional

Docker Compose berisi `caddy`, `web`, `worker`, dan `postgres`. PostgreSQL tidak dibuka ke internet.

1. CI: lint, typecheck, test, build.
2. Backup database.
3. Jalankan migrasi sekali sebagai langkah terpisah.
4. Ganti `web`, lalu `worker`.
5. Periksa `/api/health` dan status WhatsApp.

- Migrasi harus tetap cocok dengan versi aplikasi sebelumnya supaya rollback aman.
- Backup harian: database, unggahan, dan sesi WhatsApp (terenkripsi), disalin ke luar server.
- Peringatan: `heartbeat_at` lebih dari 2 menit, WhatsApp terputus > 10 menit, pesan gagal, disk > 80%.

## 12. Pengujian

| Lapisan | Yang diuji |
|---|---|
| Unit | Jatuh tempo, hari libur, denda, pengenal kode, perintah asisten |
| Integrasi (PostgreSQL asli) | Pinjam bersamaan, transaksi gagal di tengah, antrean reservasi, pembayaran ganda, hak akses |
| E2E | Login → pinjam → kembali telat → bayar denda |
| Manual | Scanner USB, kamera Android dan iPhone, cetak label lalu scan, sambungan WhatsApp dengan nomor uji |

Test otomatis tidak pernah menghubungi WhatsApp asli; `worker/whatsapp.ts` diganti tiruan.

## 13. Kondisi template saat dicek

Diuji pada commit `89c1565`, Node 22: typecheck, 87 test, dan build lolos.

`pnpm audit --prod` pada template asli menemukan 9 kerentanan, 1 di antaranya kritis. Setelah `shadcn` dipindah ke `devDependencies` dan paket turunan diperbarui lewat `overrides` di `pnpm-workspace.yaml`, tersisa 1 tingkat sedang: `esbuild` milik `drizzle-kit`, yang hanya berpengaruh pada server development. Periksa ulang sebelum rilis.
