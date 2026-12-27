# Handoff

Per 28 Desember 2026. Branch kerja: `claude/tender-dijkstra-1i9ir6`. Belum ada `main` dan belum ada pull request.

**Status: Fase 0 dan 1 selesai. Berikutnya Fase 2 (WhatsApp dan asisten).** Belum pernah dipasang di server.

## Mulai dari sini

1. Jalankan aplikasinya: [README.md](./README.md).
2. Baca [PRD](./context/PRD.md) (perilaku), [RULES](./context/RULES.md) (aturan kerja), [ARCHITECTURE](./context/ARCHITECTURE.md), [SCHEMA](./context/SCHEMA.md), [DESIGN](./context/DESIGN.md).
3. Ambil pekerjaan dari daftar di bawah. Daftar lengkap per fase ada di [TASKS](./context/TASKS.md).

Contoh pola yang diikuti semua modul, dari database sampai layar: `server/services/members.ts` → `app/api/members/` → `features/members/` → `tests/members.test.ts`.

## Yang sudah jalan

| Modul | Kode utama |
|---|---|
| Login, tiga peran, kelola pengguna | `server/auth.ts`, `server/api.ts`, `server/services/users.ts` |
| Buku, eksemplar, sampul, kategori, rak | `server/services/{books,copies,catalog-lists,cover-files}.ts` |
| Cetak label barcode | `features/labels/` |
| Anggota, jenis anggota, aturan, hari libur | `server/services/{members,member-types,settings}.ts` |
| Pinjam, kembali, perpanjang, rusak, hilang | `server/services/loans.ts`, `features/circulation/` |
| Scan USB, kamera, ketik | `features/scan/`, `server/services/scan.ts` |
| Denda, pembayaran, koreksi, pembebasan | `server/services/fines.ts` |
| Ringkasan dan log audit | `server/services/{summary,audit-list}.ts` |
| Perhitungan tanggal dan denda | `lib/dates.ts` (satu-satunya tempat) |

## Yang belum dikerjakan

### Fase 2: WhatsApp dan asisten (berikutnya)

Tabelnya sudah ada (`wa_status`, `message_template`, `conversation`, `message`), kodenya belum sama sekali. Rancangan: ARCHITECTURE bagian 7–9.

- [ ] Folder `worker/`: koneksi Baileys, QR, sambung ulang, hanya satu yang boleh berjalan
- [ ] Antrean kirim: batas harian, jeda acak, jam kirim, tombol jeda
- [ ] Halaman Chat dan pengaturan WhatsApp
- [ ] Pengingat jatuh tempo dan telat
- [ ] Asisten perintah: `MENU`, `CARI`, `PINJAMAN`, `PERPANJANG`, `DENDA`, `JAM`, `PETUGAS`, `STOP`, `MULAI`
- [ ] Notifikasi dalam aplikasi
- [ ] Service `worker` di `compose.yaml` dan `Dockerfile`, beserta backup sesi WhatsApp terenkripsi

Pemilik memilih **WhatsApp non-official** dan sudah tahu nomornya bisa diblokir.

### Fase 3 dan 4

- [ ] Reservasi: layar dan kedaluwarsa. Aturan saat pinjam, kembali, dan perpanjang sudah ada di `loans.ts`
- [ ] Katalog publik, laporan dengan ekspor CSV, kalender
- [ ] Impor CSV, isi otomatis dari ISBN, **cetak kartu anggota** (sementara kode `AG…` diketik)
- [ ] Stock opname, buku tamu, asisten AI, media WhatsApp

### Belum dibuktikan

- [ ] Build image Docker dan `docker compose up`. Belum pernah dijalankan karena registry diblokir di lingkungan pembuatannya
- [ ] Caddy, HTTPS, dan `deploy/backup.sh` di server asli. Perintah `pg_dump`/`pg_restore` sudah dicoba, skripnya belum
- [ ] Label cetak dengan printer, scanner USB, dan kamera HP asli. Baru dicoba dengan PDF dan kamera simulasi
- [ ] Kecepatan dengan data besar (target PRD: 50.000 judul)

### Kekurangan yang diketahui

- Denda rusak harus ditandai **sebelum** buku di-scan. Setelah kembali tidak bisa ditambahkan.
- Menghapus hari libur dapat menaikkan denda buku yang masih dipinjam. Tarif dan jatuh tempo tetap terkunci.
- Kapitalisasi nama penulis dan penerbit yang sudah tersimpan belum bisa dibetulkan dari layar.
- Daftar buku belum punya ekspor CSV dan kolom rak seperti di DESIGN.
- Komponen kecil masih dobel: `FilterChip` (`features/loans`, `features/fines`) dan label status pinjaman (`features/members`, `features/loans`).
- Tidak ada test browser di repo. Alur utama pernah dicoba dengan skrip Playwright sementara.
- `pnpm audit --prod` menyisakan 1 temuan tingkat sedang: `esbuild` milik `drizzle-kit`, hanya untuk development.

## Keputusan yang ditunggu dari pemilik

| Pertanyaan | Dipakai sementara |
|---|---|
| Nama perpustakaan dan logo | "Perpustakaan". Nama bisa diubah di Pengaturan |
| Sekolah, kampus, atau umum? | Sekolah/kampus |
| Aturan pinjam | Siswa 3 buku 7 hari, guru/staf 5 buku 14 hari, denda Rp 500/hari buka, tutup Minggu |
| VPS dan domain | Belum ada |
| Nomor WhatsApp khusus | Belum ada; dibutuhkan untuk uji Fase 2 |

## Jebakan

- UI memakai **Base UI**, bukan Radix. Tidak ada `asChild`; pakai `render`.
- Uang adalah rupiah utuh dalam `integer`. Tanggal kalender dihitung di WIB lewat `lib/dates.ts`, jangan `toISOString()`.
- Urutan kunci di transaksi: anggota → eksemplar (urut `id`) → pinjaman → reservasi. Menyimpang dari ini bisa menimbulkan deadlock.
- `next build` harus lolos **tanpa database**. Baca `headers()` sebelum membuka koneksi (lihat `server/session.ts`).
- Migrasi yang sudah ada tidak diedit. Ubah `server/db/schema.ts` dan `context/SCHEMA.md`, lalu `pnpm db:generate --name <nama>`.
- Versi `zxing-wasm` harus sama dengan yang dipakai `barcode-detector`.
- `pnpm test` menghapus isi database di `TEST_DATABASE_URL`.
- OpenSpec, BMAD, dan Ponytail pernah dipasang di mesin pembuat, tetapi sengaja tidak masuk repo.
