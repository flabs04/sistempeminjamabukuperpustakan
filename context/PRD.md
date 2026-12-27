# PRD: Sistem Peminjaman Buku Perpustakaan

Status: draf 1, 28 Desember 2026. Fase pengerjaan ada di [TASKS.md](./TASKS.md).

## 1. Ringkasan

Aplikasi web untuk petugas perpustakaan: katalog, anggota, peminjaman dan pengembalian lewat scan barcode, denda, laporan, serta chat WhatsApp dan asisten otomatis dalam satu dashboard.

**Masalah yang diselesaikan**

| Masalah | Solusi |
|---|---|
| Pencatatan pinjam/kembali lambat dan rawan salah | Scan kartu anggota, scan buku, selesai |
| Buku telat karena anggota lupa | Pengingat WhatsApp otomatis |
| Pertanyaan berulang ("bukunya ada?", "kapan balikin?") | Asisten WhatsApp menjawab dari data asli |
| Stok fisik tidak cocok dengan catatan | Barcode per eksemplar dan stock opname |
| Laporan dibuat manual | Dashboard dan ekspor CSV |

## 2. Asumsi (perlu dikonfirmasi pemilik)

| # | Asumsi | Kalau salah, yang berubah |
|---|---|---|
| A1 | Satu perpustakaan, satu lokasi | Skema butuh tabel cabang |
| A2 | Perpustakaan sekolah/kampus; jenis anggota bisa diatur | Hanya data awal |
| A3 | Denda berupa uang dan dihitung per hari buka | Denda bisa diset Rp 0 |
| A4 | Satu nomor WhatsApp khusus perpustakaan | Worker butuh multi-sesi |
| A5 | Tersedia server yang menyala terus (VPS) | WhatsApp tidak bisa jalan |
| A6 | Anggota tidak login ke web pada rilis pertama | Portal anggota maju dari fase 4 |

## 3. Pengguna

| Peran | Kebutuhan utama |
|---|---|
| **Admin** (`admin`) | Semua akses: aturan, pengguna, sambungan WhatsApp, pembebasan denda |
| **Petugas** (`librarian`) | Sirkulasi, katalog, anggota, terima pembayaran, balas chat |
| **Pimpinan** (`viewer`) | Hanya lihat dashboard dan laporan |
| **Anggota** (tanpa login) | Cari buku di katalog publik, tanya lewat WhatsApp |

### Hak akses

| Aksi | Admin | Petugas | Pimpinan |
|---|:-:|:-:|:-:|
| Lihat dashboard dan laporan | ✅ | ✅ | ✅ |
| Pinjam, kembali, perpanjang, reservasi | ✅ | ✅ | ❌ |
| Kelola buku, eksemplar, anggota | ✅ | ✅ | ❌ |
| Terima pembayaran denda | ✅ | ✅ | ❌ |
| Bebaskan denda, koreksi pembayaran | ✅ | ❌ | ❌ |
| Balas chat | ✅ | ✅ | ❌ |
| Stock opname: scan / tutup | ✅ / ✅ | ✅ / ❌ | ❌ |
| Aturan, pengguna, WhatsApp, log audit | ✅ | ❌ | ❌ |

## 4. Kebutuhan fungsional

Prioritas: **P0** wajib rilis pertama, **P1** segera setelahnya, **P2** nanti.

### Sirkulasi

| ID | P | Kebutuhan |
|---|---|---|
| SIR-1 | P0 | Pinjam: scan anggota, scan satu atau beberapa buku, konfirmasi. |
| SIR-2 | P0 | Tolak peminjaman dengan alasan jelas bila melanggar aturan (bagian 5). |
| SIR-3 | P0 | Kembali: cukup scan buku. Sistem menemukan pinjamannya dan menghitung denda. |
| SIR-4 | P0 | Saat kembali, petugas bisa menandai kondisi rusak dan mengisi biayanya. |
| SIR-5 | P0 | Tandai buku hilang; biaya awal mengikuti harga eksemplar dan bisa diubah. |
| SIR-6 | P0 | Perpanjang sesuai batas jenis anggota, ditolak bila telat atau sudah dipesan orang lain. |
| SIR-7 | P1 | Reservasi judul yang sedang habis, dengan antrean berurutan. |
| SIR-8 | P1 | Buku kembali yang ada antreannya otomatis ditahan untuk pemesan pertama. |

### Scan barcode

| ID | P | Kebutuhan |
|---|---|---|
| SCN-1 | P0 | Scanner USB/Bluetooth (mode keyboard) langsung jalan di meja sirkulasi. |
| SCN-2 | P0 | Scan lewat kamera HP atau laptop. |
| SCN-3 | P0 | Kode dapat diketik manual bila barcode rusak. |
| SCN-4 | P0 | Setiap eksemplar punya barcode sendiri; label dapat dicetak massal. |
| SCN-5 | P0 | Scan ISBN saat menambah buku. Judul yang sudah ada langsung ditawarkan tambah eksemplar. |
| SCN-6 | P1 | ISBN baru mengisi data buku otomatis dari sumber publik bila ditemukan; bila tidak, isi manual. |
| SCN-7 | P1 | Kartu anggota berbarcode dapat dicetak. |

> ISBN menandai **judul**, bukan buku fisik. Lima eksemplar judul yang sama punya ISBN yang sama, sehingga peminjaman wajib memakai barcode eksemplar (`BK000001`).

### Katalog dan anggota

| ID | P | Kebutuhan |
|---|---|---|
| KAT-1 | P0 | CRUD buku: ISBN, judul, penulis, penerbit, tahun, kategori, nomor panggil, sampul. |
| KAT-2 | P0 | CRUD eksemplar: barcode, rak, kondisi, status, harga. |
| KAT-3 | P0 | Buku yang pernah dipinjam diarsipkan, tidak dihapus. |
| KAT-4 | P1 | Katalog publik tanpa login: cari judul/penulis dan lihat ketersediaan. |
| KAT-5 | P1 | Impor buku dan anggota dari CSV, dengan pratinjau kesalahan per baris. |
| ANG-1 | P0 | CRUD anggota, jenis anggota, masa berlaku, status. |
| ANG-2 | P0 | Detail anggota: pinjaman aktif, riwayat, denda, dan tautan chat. |
| ANG-3 | P0 | Catat persetujuan menerima WhatsApp otomatis, dan bisa dicabut. |

### Denda

| ID | P | Kebutuhan |
|---|---|---|
| DND-1 | P0 | Denda telat dihitung otomatis saat buku kembali. |
| DND-2 | P0 | Catat pembayaran penuh atau sebagian: tunai, transfer, QRIS (dicatat manual). |
| DND-3 | P0 | Admin dapat membebaskan denda dengan alasan wajib. |
| DND-4 | P0 | Pembayaran tidak dapat diubah atau dihapus; koreksi berupa catatan baru. |

### WhatsApp dan asisten

| ID | P | Kebutuhan |
|---|---|---|
| WA-1 | P1 | Admin menyambungkan nomor dengan scan QR dari dashboard, dan melihat statusnya. |
| WA-2 | P1 | Halaman Chat: daftar percakapan, isi chat, balas, belum dibaca, panel data anggota. |
| WA-3 | P1 | Pengingat otomatis: menjelang jatuh tempo, telat, reservasi siap diambil. |
| WA-4 | P1 | Isi template dapat diubah dan tiap jenis dapat dimatikan. |
| WA-5 | P1 | Tombol **Jeda semua pengiriman**. |
| WA-6 | P1 | Asisten menjawab perintah pada bagian 6 dari data asli. |
| WA-7 | P1 | Petugas dapat mengambil alih chat; asisten diam sampai dikembalikan. |
| WA-8 | P2 | Asisten memahami kalimat bebas dengan AI. |
| WA-9 | P2 | Gambar dan dokumen. Sebelum itu, pesan media tampil sebagai "[gambar]". |

### Dashboard, laporan, operasional

| ID | P | Kebutuhan |
|---|---|---|
| LAP-1 | P0 | Ringkasan: dipinjam hari ini, dikembalikan, jatuh tempo hari ini, telat, denda belum dibayar. |
| LAP-2 | P0 | Tren peminjaman 12 bulan, buku terpopuler, dan pinjaman yang perlu ditindaklanjuti. |
| LAP-3 | P1 | Laporan sirkulasi, koleksi, anggota, dan denda per periode; ekspor CSV. |
| OPR-1 | P1 | Kalender jatuh tempo dan hari libur. |
| OPR-2 | P1 | Notifikasi dalam aplikasi: WhatsApp terputus, chat baru, reservasi siap. |
| OPR-3 | P2 | Buku tamu: scan kartu saat berkunjung. |
| OPR-4 | P2 | Stock opname: scan rak, lalu daftar yang belum ditemukan. |
| OPR-5 | P0 | Log audit untuk aksi penting. |

## 5. Aturan bisnis

| ID | Aturan |
|---|---|
| BR-1 | Peminjam harus berstatus `active` dan masa berlakunya belum lewat. |
| BR-2 | Pinjaman aktif + buku baru ≤ `loan_limit` jenis anggota. |
| BR-3 | Ditolak bila ada pinjaman telat, atau denda belum lunas > `max_unpaid_fine`. |
| BR-4 | Hanya eksemplar `available` yang bisa dipinjam. `on_hold` hanya untuk pemesannya. |
| BR-5 | Jatuh tempo = tanggal pinjam + `loan_days`. Bila jatuh di hari tutup, digeser ke hari buka berikutnya. |
| BR-6 | Hari telat = jumlah **hari buka** setelah jatuh tempo sampai tanggal kembali. Hari tutup tidak dihitung. |
| BR-7 | Denda telat = hari telat × tarif, maksimal `max_fine` bila diisi. Tarif dikunci saat pinjam, jadi perubahan aturan tidak berlaku mundur. |
| BR-8 | Perpanjangan menghitung jatuh tempo baru dari **jatuh tempo lama**. Ditolak bila telat, melewati batas, atau judulnya ada di antrean reservasi. |
| BR-9 | Reservasi hanya untuk judul tanpa eksemplar tersedia; maksimal satu reservasi terbuka per judul per anggota. |
| BR-10 | Buku ditahan `hold_days` hari buka, lalu diberikan ke antrean berikutnya. |
| BR-11 | Beberapa buku dalam satu transaksi: berhasil semua atau gagal semua. |
| BR-12 | Semua tanggal memakai WIB (`Asia/Jakarta`). |

**Contoh hitung** (tarif Rp 500, tutup Minggu, tanpa batas denda): jatuh tempo Jumat 8 Januari 2027, kembali Selasa 12 Januari 2027. Sabtu, Senin, dan Selasa dihitung, Minggu tidak: 3 hari, **Rp 1.500**.

**Nilai awal** (dapat diubah admin):

| Jenis | Maks. buku | Lama | Perpanjang | Denda/hari |
|---|--:|--:|--:|--:|
| Siswa/Mahasiswa | 3 | 7 hari | 1× | Rp 500 |
| Guru/Dosen/Staf | 5 | 14 hari | 2× | Rp 500 |

## 6. Asisten perpustakaan di WhatsApp

Rilis pertama memakai perintah tetap, bukan AI: jawabannya pasti, tanpa biaya, dan mudah diuji.

| Perintah | Jawaban | Syarat |
|---|---|---|
| `MENU` atau pesan tak dikenal | Daftar perintah | – |
| `CARI <judul/penulis>` | Maks. 5 judul, jumlah tersedia, dan rak | – |
| `PINJAMAN` | Pinjaman aktif dan jatuh temponya | Nomor terdaftar |
| `PERPANJANG <kode buku>` | Memperpanjang sesuai BR-8 | Nomor terdaftar |
| `PESAN <kode judul>` | Reservasi sesuai BR-9; kode berasal dari hasil `CARI` | Nomor terdaftar |
| `DENDA` | Total denda dan rinciannya | Nomor terdaftar |
| `JAM` | Jam buka, alamat, hari libur terdekat | – |
| `PETUGAS` | Menyerahkan chat ke petugas | – |
| `STOP` / `MULAI` | Mematikan / menyalakan pesan otomatis | Nomor terdaftar |

- Data pribadi hanya diberikan bila nomor pengirim **terverifikasi cocok** dengan data anggota.
- Balasan "tidak dikenal" maksimal sekali per 10 menit per chat agar tidak terjadi bot saling membalas.
- Pesan grup, status, dan siaran diabaikan.

**Fase AI (WA-8):** AI hanya memilih salah satu perintah di atas dan mengisi parameternya. Data tetap diambil oleh kode aplikasi. AI tidak mengakses database, tidak melihat data anggota lain, dan aksi yang mengubah data harus dikonfirmasi anggota.

### Template pesan awal

| Kunci | Isi |
|---|---|
| `loan_due_soon` | Halo {nama}, buku "{judul}" jatuh tempo {tanggal}. Balas PERPANJANG {kode} untuk memperpanjang, atau STOP untuk berhenti menerima pesan ini. |
| `loan_overdue` | Halo {nama}, buku "{judul}" sudah lewat jatuh tempo sejak {tanggal}. Mohon dikembalikan ke {perpustakaan}. |
| `reservation_ready` | Halo {nama}, buku pesananmu "{judul}" sudah siap. Ambil sebelum {tanggal}. |

Pengingat telat dikirim pada hari telat ke-1, 3, dan 7, lalu berhenti. Beberapa buku untuk anggota yang sama digabung dalam satu pesan.

## 7. Kebutuhan non-fungsional

| Area | Target |
|---|---|
| Kecepatan | Hasil scan tampil < 500 ms (p95) di jaringan lokal; pencarian < 1 detik pada 50.000 judul |
| Kapasitas | 50.000 eksemplar, 10.000 anggota, 20 petugas bersamaan |
| Ketersediaan | Sirkulasi tetap jalan saat WhatsApp mati |
| Perangkat | Chrome, Edge, Safari terbaru; lebar mulai 360 px |
| Aksesibilitas | WCAG 2.1 AA; meja sirkulasi dapat dipakai penuh dengan keyboard |
| Privasi | Kumpulkan data seperlunya; isi chat dihapus setelah 12 bulan |
| Cadangan | Backup harian, uji pemulihan setiap bulan |

## 8. Ukuran keberhasilan

- Transaksi satu buku selesai ≤ 15 detik.
- Pengembalian telat turun 30% dalam 3 bulan (butuh data awal sebelum pengingat dinyalakan).
- ≥ 95% transaksi memakai scan, bukan ketik manual.
- Selisih stock opname < 2%.

## 9. Di luar cakupan

Multi-cabang, e-book, payment gateway, RFID, aplikasi mobile native, pertukaran data MARC21/SLiMS, broadcast promosi WhatsApp.

## 10. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Nomor WhatsApp diblokir karena memakai library non-official | Chat dan pengingat mati | Nomor khusus (bukan nomor pribadi), hanya ke anggota yang setuju, batas harian, jeda acak, tombol jeda. Sirkulasi tidak bergantung pada WhatsApp. **Risiko berkurang, tidak hilang.** |
| Protokol WhatsApp berubah dan library rusak | Pesan tertahan | Versi dikunci, pembaruan diuji dulu, pesan kedaluwarsa dibatalkan |
| Label barcode belum tertempel di buku lama | Peluncuran tertunda | Cetak massal, tempel per rak, ketik manual sementara |
| Data lama berantakan | Impor gagal | Pratinjau kesalahan per baris |
