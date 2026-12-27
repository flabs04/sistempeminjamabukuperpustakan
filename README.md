# Sistem Peminjaman Buku Perpustakaan

Next.js 16, PostgreSQL, Drizzle, Better Auth. Melanjutkan proyek ini? Mulai dari [`HANDOFF.md`](./HANDOFF.md). Rencana dan aturan ada di [`context/`](./context).

## Menjalankan di komputer

Butuh [Node 24](https://nodejs.org), pnpm 10 (`npm install -g pnpm@10.33.2`), dan Docker Desktop untuk database. Tanpa Docker, pakai PostgreSQL 16 atau lebih baru dan sesuaikan `DATABASE_URL`.

1. Salin `.env.example` menjadi `.env`, lalu isi `BETTER_AUTH_SECRET` dengan hasil perintah ini:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

2. Nyalakan database, pasang dependensi, dan siapkan tabel:

```bash
docker compose -f compose.dev.yaml up -d
pnpm install
pnpm db:migrate
pnpm db:seed
```

3. Buat admin pertama. Kata sandi minimal 10 karakter. macOS atau Linux:

```bash
read -rs USER_PASSWORD && export USER_PASSWORD
pnpm user:create --name "Nama Admin" --email admin@example.com --role admin
```

Windows PowerShell:

```powershell
$env:USER_PASSWORD = "ganti-kata-sandi-ini"
pnpm user:create --name "Nama Admin" --email admin@example.com --role admin
```

4. Jalankan `pnpm dev`, lalu buka <http://localhost:3000/sign-in>.

Kamera untuk scan hanya jalan di `localhost` atau HTTPS. Membuka alamat IP komputer dari HP tidak cukup.

## Perintah

| Perintah | Fungsi |
|---|---|
| `pnpm lint`, `pnpm typecheck`, `pnpm build` | Pemeriksaan |
| `pnpm test` | Semua test. Butuh `TEST_DATABASE_URL` ke database berakhiran `_test`, **yang isinya akan dihapus** |
| `pnpm db:generate --name <nama>` | Membuat migrasi dari `server/db/schema.ts` |
| `pnpm db:migrate` | Menjalankan migrasi |

Database untuk test dibuat sekali:

```bash
docker compose -f compose.dev.yaml exec postgres createdb -U perpus perpus_test
```

## Deploy ke VPS

Domain harus sudah mengarah ke server. Isi `.env` di server dengan `DOMAIN`, `POSTGRES_PASSWORD` (pakai `openssl rand -hex 24`, karena masuk ke alamat koneksi), dan `BETTER_AUTH_SECRET`.

```bash
docker compose up -d --build
```

Migrasi berjalan otomatis sebelum aplikasi menyala. Buat admin pertama:

```bash
read -rs USER_PASSWORD && export USER_PASSWORD
docker compose run --rm -e USER_PASSWORD migrate pnpm user:create --name "Nama Admin" --email admin@example.com --role admin
unset USER_PASSWORD
```

### Backup

`deploy/backup.sh <folder>` menyimpan database dan unggahan, lalu memeriksa bahwa hasilnya terbaca. Jadwalkan tiap hari (contoh cron ada di dalam file), dan salin foldernya ke luar server.

Uji pemulihan sebulan sekali ke database terpisah, supaya data asli tidak tersentuh:

```bash
docker compose exec postgres createdb -U perpus perpus_restore_check
docker compose exec -T postgres pg_restore -U perpus -d perpus_restore_check --exit-on-error < /srv/backup/db-TANGGAL.dump
docker compose exec postgres psql -U perpus -d perpus_restore_check -c "select count(*) from loan"
docker compose exec postgres dropdb -U perpus perpus_restore_check
```

## Lisensi

Tampilan berasal dari template [Chronicle](https://github.com/shadcnstore/shadcn-dashboard-landing-template) (MIT, lihat `LICENSE`). Font di `app/fonts` memakai SIL Open Font License.
