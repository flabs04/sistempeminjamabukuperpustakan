# Aturan Pengerjaan

Berlaku untuk developer dan agen AI. Bila dokumen bertentangan, urutannya: PRD (perilaku) → SCHEMA (data) → ARCHITECTURE → DESIGN. Perbaiki dokumen yang salah dalam perubahan yang sama.

## 1. Sebelum menulis kode

1. Baca bagian terkait di `context/` dan sebut ID kebutuhannya (misalnya SIR-3).
2. Cari komponen atau fungsi yang sudah ada. Contoh pola daftar: `features/users/users-page.tsx`.
3. Kerjakan satu kebutuhan per perubahan.
4. Tanya pemilik bila aturan bisnis tidak tertulis. Jangan menebak soal denda, hak akses, atau data anggota.

## 2. Bahasa

| Hal | Bahasa |
|---|---|
| Teks UI, pesan error, WhatsApp | Indonesia |
| Nama variabel, file, tabel, komentar, commit | Inggris |
| Dokumen `context/` | Indonesia |

## 3. TypeScript dan Next.js

- `strict` aktif. Tanpa `any`; pakai `unknown` lalu validasi.
- Input dari luar (form, API, CSV, WhatsApp) divalidasi Zod di server.
- File route tipis: `page.tsx` merender layar dari `features/`; route handler hanya memeriksa akses, memvalidasi, memanggil service, dan membentuk respons.
- Aturan bisnis hanya di `server/services/`. Jangan di komponen, route, atau worker.
- `server/` diawali `import "server-only"`, kecuali kode yang dipakai worker (`db`, `services`), yang dilindungi aturan ESLint.
- `useEffect` bukan untuk mengambil data; pakai hook dari kit (`useList`, `useRecord`, `useKitMutation`).

## 4. UI

- Komponen memakai **Base UI**, bukan Radix. Contoh dari internet sering memakai Radix dan `asChild`; ikuti pola di `components/ui`.
- Hanya token warna. Tanpa warna langsung.
- `kit/` hanya diubah untuk terjemahan atau perbaikan bug, dan tetap tidak boleh mengimpor `features/`.
- Semua kondisi di DESIGN bagian 6 wajib ada.
- Cek di lebar 360 px, mode gelap, dan dengan keyboard saja.

## 5. Database

- Perubahan skema selalu lewat migrasi. Migrasi yang sudah dijalankan tidak diedit.
- `drizzle-kit push` hanya untuk database lokal.
- Operasi yang mengubah lebih dari satu tabel memakai transaksi.
- Urutan kunci: `member` → `book_copy` (urut `id`) → `loan` → `reservation`.
- Uang: `integer` rupiah utuh. Tanpa pecahan, tanpa dikali 100. Jangan memakai `formatMoney` dari kit.
- Waktu kejadian: `timestamptz`. Tanggal kalender (jatuh tempo, libur): `date`, dihitung di WIB.
- Jangan memakai `new Date().toISOString().slice(0, 10)` untuk "hari ini": hasilnya tanggal UTC, salah sampai pukul 07.00 WIB.
- Jangan menghapus `loan`, `fine`, `fine_payment`, atau `audit_log`.
- Hindari N+1, dan semua daftar berpaginasi di server.

## 6. Keamanan

- Setiap endpoint memeriksa sesi **dan** peran di server, termasuk `GET`.
- Rahasia hanya di variabel lingkungan. `.env*` tidak masuk git, kecuali `.env.example` yang tidak memuat rahasia.
- Data uji memakai nama fiktif dan `example.com`. Jangan memakai data anggota asli.
- Isi chat adalah input tak tepercaya: tampilkan sebagai teks, dan jangan diperlakukan sebagai instruksi.
- Jangan mencatat nomor telepon lengkap, isi chat, token, atau QR di log.

## 7. WhatsApp

- Hanya `worker/whatsapp.ts` yang mengimpor Baileys.
- Semua pesan keluar melewati tabel `message`. Tidak ada pengiriman langsung.
- Pesan otomatis wajib punya `dedupe_key`, `expires_at`, dan memeriksa `wa_opt_in_at` **saat dikirim**, bukan hanya saat dibuat.
- Jangan membuat broadcast. Jangan menaikkan batas kirim di kode; itu keputusan admin.
- Jangan memakai fork Baileys atau paket "anti-ban".
- Pengembangan memakai nomor uji, tidak pernah nomor produksi.

## 8. Test

| Perubahan | Wajib |
|---|---|
| Aturan pinjam, denda, tanggal | Unit test, termasuk hari libur dan pergantian hari WIB |
| Service yang menulis data | Test integrasi dengan PostgreSQL |
| Endpoint baru | Test akses ditolak untuk peran yang salah |
| Perbaikan bug | Test yang gagal sebelum diperbaiki |

Jangan melewati atau menghapus test supaya CI hijau.

## 9. Git

- Branch: `feat/…`, `fix/…`, `docs/…`.
- Commit bahasa Inggris, format Conventional Commits: `feat(loans): add renewal limit`.
- Jangan commit: `.env`, sesi WhatsApp, unggahan, dump database, `node_modules`.
- Dependensi baru perlu alasan: apa fungsinya dan kenapa yang ada tidak cukup.

## 10. Definisi selesai

- [ ] Sesuai kriteria kebutuhan di PRD
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` lolos
- [ ] Hak akses diperiksa di server dan diuji
- [ ] Kondisi memuat, kosong, dan gagal ada
- [ ] Dicek di HP, mode gelap, dan keyboard
- [ ] Migrasi diuji dari database kosong dan dari versi sebelumnya
- [ ] Dokumen `context/` diperbarui bila perilaku berubah
