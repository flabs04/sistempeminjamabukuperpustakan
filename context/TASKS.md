# Rencana Pengerjaan

Setiap fase dapat dipakai sendiri. Jangan mulai fase berikutnya sebelum **Selesai bila** terpenuhi.

## Fase 0: Fondasi

- [x] Salin template (commit `89c1565`), hapus halaman yang tidak dipakai (ARCHITECTURE bagian 4)
- [x] Merek, navigasi, dan teks bahasa Indonesia; `DEMO_NOW = null`
- [x] PostgreSQL, Drizzle, migrasi pertama, data awal
- [x] Better Auth, tiga peran, perintah CLI untuk admin pertama
- [x] Adapter HTTP, format error, pemeriksa hak akses
- [x] Docker Compose lokal dan CI
- [ ] CI hijau di GitHub dan image Docker berhasil dibuat (belum pernah dijalankan)

**Selesai bila:** petugas bisa login, akses tanpa login ditolak, dan CI hijau.

## Fase 1: Inti perpustakaan (rilis pertama)

- [x] Buku, eksemplar, kategori, rak: KAT-1–3
- [x] Anggota dan jenis anggota: ANG-1–3
- [x] Barcode: scanner USB, kamera, ketik manual, cetak label: SCN-1–5
- [x] Pinjam, kembali, perpanjang, rusak, hilang: SIR-1–6
- [x] Denda dan pembayaran: DND-1–4
- [x] Ringkasan dan log audit: LAP-1–2, OPR-5
- [x] Skrip backup; pemulihan database sudah dicoba di mesin development
- [ ] Uji label cetak dengan scanner USB dan kamera HP sungguhan
- [ ] Uji backup dan pemulihan di server asli

**Selesai bila:** label hasil cetak dapat di-scan dengan scanner USB dan HP; dua pinjaman bersamaan atas eksemplar yang sama hanya berhasil satu; contoh hitung denda di PRD menghasilkan Rp 1.500.

## Fase 2: WhatsApp dan asisten

- [ ] Worker, sambungan QR, status, tombol jeda: WA-1, WA-5
- [ ] Chat di dashboard: WA-2, WA-7
- [ ] Pengingat dan template: WA-3, WA-4
- [ ] Asisten perintah: WA-6
- [ ] Notifikasi dalam aplikasi: OPR-2

**Selesai bila:** worker yang dimulai ulang tidak mengirim pesan dobel; nomor asing tidak bisa melihat data anggota; `STOP` menghentikan pesan otomatis; sirkulasi tetap jalan saat worker mati. Uji 7 hari dengan nomor uji sebelum memakai nomor asli.

## Fase 3: Layanan dan laporan

- [ ] Reservasi dan antrean: SIR-7–8
- [ ] Katalog publik: KAT-4
- [ ] Laporan, ekspor, dan kalender: LAP-3, OPR-1
- [ ] Impor CSV, isi otomatis ISBN, kartu anggota: KAT-5, SCN-6–7

Perintah asisten `PESAN` dan pesan `reservation_ready` baru dinyalakan di fase ini.

**Selesai bila:** buku kembali otomatis ditahan untuk antrean pertama, dan angka laporan cocok dengan data transaksi.

## Fase 4: Pengembangan

- [ ] Stock opname dan buku tamu: OPR-3–4
- [ ] Asisten AI: WA-8
- [ ] Media WhatsApp: WA-9
- [ ] Portal anggota (perlu PRD tambahan)

## Keputusan yang ditunggu dari pemilik

| # | Pertanyaan | Nilai sementara | Dibutuhkan |
|---|---|---|---|
| 1 | Nama perpustakaan dan logo | "Perpustakaan" | Fase 0 |
| 2 | Perpustakaan sekolah, kampus, atau umum? | Sekolah/kampus | Fase 0 |
| 3 | Aturan pinjam dan denda | Tabel di PRD bagian 5 | Fase 1 |
| 4 | Jenis printer dan ukuran label | A4, 3 × 8 | Fase 1 |
| 5 | VPS dan domain | Belum ada | Akhir fase 1 |
| 6 | Nomor WhatsApp khusus | Belum ada | Fase 2 |
