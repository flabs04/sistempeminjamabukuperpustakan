# Desain UI

Tampilan mengikuti template Chronicle: sidebar terang, kartu putih bersudut lembut, satu aksen biru kobalt. Sumber nilai warna adalah `app/globals.css`; tabel di bawah hanya ringkasan.

## 1. Prinsip

1. **Meja sirkulasi paling utama.** Petugas dapat menyelesaikan transaksi tanpa mouse.
2. **Pakai yang ada.** Urutan: `components/ui` → `kit/` → komponen baru.
3. **Status tidak hanya warna.** Selalu ada teks atau ikon.
4. **Bahasa sehari-hari.** "Buku ini sedang dipinjam", bukan "Error 409".

## 2. Token

### Warna

| Token | Terang | Gelap | Pemakaian |
|---|---|---|---|
| `background` | `oklch(0.974 0.006 255)` | `oklch(0.165 0.016 264)` | Latar halaman |
| `card` | `oklch(0.997 0.002 255)` | `oklch(0.205 0.019 264)` | Kartu |
| `foreground` | `oklch(0.19 0.028 264)` | `oklch(0.95 0.008 255)` | Teks utama |
| `muted-foreground` | `oklch(0.445 0.03 262)` | `oklch(0.72 0.025 258)` | Teks pendukung |
| `primary` | `oklch(0.515 0.19 263)` | `oklch(0.67 0.16 262)` | Aksi utama, seri grafik utama |
| `border` | `oklch(0.905 0.012 258)` | `oklch(0.29 0.02 264)` | Garis |
| `success` | `oklch(0.455 0.115 155)` | `oklch(0.76 0.13 155)` | Tersedia, lunas |
| `warning` | `oklch(0.56 0.12 68)` | `oklch(0.8 0.12 78)` | Segera jatuh tempo |
| `info` | `oklch(0.455 0.12 240)` | `oklch(0.76 0.1 235)` | Dipinjam, siap diambil |
| `destructive` | `oklch(0.53 0.2 25)` | `oklch(0.72 0.17 24)` | Telat, hilang, gagal |

Jangan menulis warna langsung (`bg-blue-600`, `#2f5bd8`) di komponen.

### Lainnya

| Hal | Nilai |
|---|---|
| Font | Hanken Grotesk; JetBrains Mono untuk angka besar dan kode barcode |
| Radius dasar | `0.625rem` |
| Bayangan | `--surface-shadow`, `--surface-shadow-raised` |
| Ikon | `lucide-react` |
| Mode | Terang (default) dan gelap |
| Target sentuh | Minimal 44 × 44 px di HP |

## 3. Navigasi

Diatur di `config/nav.ts`. Satu daftar ini mengisi sidebar, pencarian ⌘K, dan pintasan `G` + huruf.

| Grup | Menu | Pintasan | Peran |
|---|---|:-:|---|
| – | Ringkasan | `G O` | Semua |
| – | Laporan | `G A` | Semua |
| Sirkulasi | Pinjam & Kembali | `G S` | Admin, Petugas |
| Sirkulasi | Peminjaman (badge: telat) | `G P` | Admin, Petugas |
| Sirkulasi | Reservasi | `G R` | Admin, Petugas |
| Sirkulasi | Denda | `G D` | Admin, Petugas |
| Koleksi | Buku | `G B` | Admin, Petugas |
| Koleksi | Cetak Label | – | Admin, Petugas |
| Koleksi | Stock Opname | – | Admin, Petugas |
| Layanan | Anggota | `G U` | Admin, Petugas |
| Layanan | Chat WhatsApp (badge: belum dibaca) | `G C` | Admin, Petugas |
| Layanan | Kalender | `G L` | Admin, Petugas |
| Layanan | Buku Tamu | – | Admin, Petugas |
| Bawah | Notifikasi, Pengaturan | `G N`, `G E` | Semua (isi sesuai peran) |

Pemilih workspace di kiri atas diganti nama perpustakaan tanpa dropdown, karena hanya ada satu perpustakaan.

## 4. Halaman utama

### Pinjam & Kembali

```text
┌───────────────────────────────────────────────────────────┐
│ Pinjam & Kembali                    [ Pinjam | Kembali ]  │
├───────────────────────────────────────────────────────────┤
│ ▌ Scan kartu anggota atau buku…              [ Kamera ]   │
├──────────────────────────────┬────────────────────────────┤
│ Anggota                      │ Buku (2)                   │
│ Nama, kode, jenis            │ BK000123  Judul        [x] │
│ Pinjaman aktif: 1 dari 3     │ BK000124  Judul        [x] │
│ Denda: Rp 0                  │ Jatuh tempo: 4 Jan 2027    │
│ ● Boleh meminjam             │ [ Pinjamkan 2 buku ]       │
└──────────────────────────────┴────────────────────────────┘
```

- Input scan fokus otomatis saat halaman dibuka dan setelah setiap aksi.
- Mode Pinjam: urutan scan bebas, anggota dulu atau buku dulu.
- Mode Kembali: setiap scan langsung diproses, hasil terbaru di atas, denda ditampilkan besar.
- Anggota yang tidak boleh meminjam: alasan ditampilkan dan tombol dinonaktifkan.
- `Ctrl+Enter` konfirmasi, `Esc` batal, `F2` ganti mode.
- Di HP: satu kolom, tombol kamera besar, tombol konfirmasi menempel di bawah.

### Ringkasan

| Baris | Isi | Komponen |
|---|---|---|
| 1 | Dipinjam hari ini, Dikembalikan, Jatuh tempo hari ini, Telat | `StatCard` |
| 2 | Tren peminjaman 12 bulan (besar), Denda belum dibayar | `Widget`, `pill-bars` |
| 3 | Perlu ditindaklanjuti, Buku terpopuler | `DataTable`, `HorizontalWidget` |

Tombol utama: **Mulai scan**.

### Buku

Mengikuti pola `features/users/users-page.tsx`: tab, filter, tabel, paginasi. Aksi massal memakai `kit/ui-patterns/bulk-action-bar.tsx`.

- Kolom: sampul + judul + penulis, ISBN, kategori, rak, tersedia/total, status.
- Tab: Semua, Tersedia, Habis, Diarsipkan. Aksi massal: cetak label, ekspor CSV.
- **Tambah buku** dimulai dari scan ISBN, dengan tautan "Isi manual".

### Chat WhatsApp

Tiga panel: daftar percakapan, isi chat, dan data anggota.

| Elemen | Perilaku |
|---|---|
| Spanduk status | Tampil bila WhatsApp terputus atau pengiriman dijeda |
| Label pengirim | Asisten, Sistem, atau nama petugas |
| Mode | Sakelar "Dijawab asisten" / "Dijawab petugas" |
| Status pesan | Menunggu, Terkirim, Sampai, Dibaca, Gagal + tombol Kirim ulang |
| Panel anggota | Pinjaman aktif, denda, tombol buka profil; nomor asing: "Hubungkan ke anggota" |

Mengirim balasan otomatis mengubah mode menjadi "Dijawab petugas". Di HP hanya satu panel yang tampil.

### Pengaturan WhatsApp

Status dan nomor tersambung, QR dengan hitung mundur, **Jeda semua pengiriman**, jam dan batas kirim, editor template dengan pratinjau. Tampilkan catatan: "Koneksi ini tidak resmi. Pakai nomor khusus perpustakaan, bukan nomor pribadi."

### Katalog publik

Kotak pencarian besar, kartu buku, dan status **Tersedia (2)** atau **Sedang dipinjam**. Tidak pernah menampilkan siapa peminjamnya.

### Label barcode

- Isi: nama perpustakaan, judul singkat, barcode Code 128, kode terbaca, nomor panggil.
- Lembar A4, 3 × 8 label, ukuran dapat diatur. Barcode hitam di atas putih, area kosong di kiri-kanan minimal 10× lebar garis terkecil.
- Selalu ada tombol **Cetak halaman uji**. Cetak pada skala 100%.

## 5. Status

Pakai `StatusBadge` dari kit.

| Objek | Status | Label | Tone |
|---|---|---|---|
| Eksemplar | `available` | Tersedia | success |
| | `on_loan` | Dipinjam | info |
| | `on_hold` | Ditahan | warning |
| | `maintenance` | Perbaikan | neutral |
| | `lost` | Hilang | danger |
| | `withdrawn` | Ditarik | muted |
| Pinjaman | aktif | Dipinjam | info |
| | aktif, jatuh tempo ≤ 1 hari | Segera kembali | warning |
| | aktif, lewat jatuh tempo | Telat {n} hari | danger |
| | `returned` | Dikembalikan | success |
| | `lost` | Hilang | danger |
| Denda | `unpaid` / `paid` / `waived` | Belum dibayar / Lunas / Dibebaskan | danger / success / muted |
| Reservasi | `waiting` / `ready` | Menunggu / Siap diambil | neutral / info |
| | `fulfilled` / `expired` / `cancelled` | Sudah diambil / Kedaluwarsa / Dibatalkan | success / muted / muted |

## 6. Kondisi layar

Setiap layar data menangani semua kondisi ini:

| Kondisi | Tampilan |
|---|---|
| Memuat | Skeleton seukuran isi |
| Kosong | `EmptyState` + aksi pertama ("Tambah buku pertama") |
| Tidak ditemukan | "Tidak ada hasil untuk …" + Hapus filter |
| Gagal | `ErrorState` + Coba lagi |
| Tanpa akses | Halaman 403 |

Template menyediakan `?latency=800`, `?fail=1`, dan `?empty=1` pada adapter memori. Adapter HTTP perlu mendukungnya di mode development.

## 7. Bahasa dan format

| Hal | Format |
|---|---|
| Sapaan | "Anda" di dashboard; "kamu" atau nama di WhatsApp |
| Tombol | Kata kerja: "Pinjamkan 2 buku", "Terima pembayaran" |
| Uang | `Rp 1.500.000` |
| Tanggal | `28 Des 2026`; dengan jam: `28 Des 2026, 14.30 WIB` |
| Telepon | Tampil `0812-3456-7890`, simpan `6281234567890` |

| Hindari | Pakai |
|---|---|
| Terjadi kesalahan | Buku BK000123 sedang dipinjam sampai 4 Jan 2027. |
| Data berhasil disimpan | Buku ditambahkan |
| Apakah Anda yakin? | Tandai "Laskar Pelangi" sebagai hilang? Biaya Rp 85.000 akan ditagihkan. |

## 8. Aksesibilitas

- Kontras teks minimal 4,5:1 di kedua mode.
- Hasil scan diumumkan lewat `aria-live="polite"`, kegagalan lewat `role="alert"`.
- Fokus terlihat, dan kembali ke pemicunya setelah dialog ditutup.
- Bunyi scan dapat dimatikan dan selalu disertai tampilan visual.
- Hormati `prefers-reduced-motion`.
