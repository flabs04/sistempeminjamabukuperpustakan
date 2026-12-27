# Sistem Peminjaman Buku Perpustakaan

Next.js 16, PostgreSQL, Drizzle, Better Auth. Rencana dan aturan ada di [`context/`](./context); status pengerjaan di [`context/TASKS.md`](./context/TASKS.md).

## Menjalankan di komputer

Butuh Node 24, pnpm 10, dan PostgreSQL 16 atau lebih baru. Kalau punya Docker, database bisa dinyalakan dengan `docker compose -f compose.dev.yaml up -d`.

1. Salin `.env.example` menjadi `.env`, lalu isi nilainya. Untuk `BETTER_AUTH_SECRET`, jalankan `openssl rand -base64 32`.
2. Pasang dependensi dan siapkan database:

```bash
pnpm install
set -a; . ./.env; set +a
pnpm db:migrate
pnpm db:seed
```

3. Buat admin pertama. Kata sandi minimal 10 karakter, dan tidak tersimpan di riwayat terminal:

```bash
read -rs USER_PASSWORD && export USER_PASSWORD
pnpm user:create --name "Nama Admin" --email admin@example.com --role admin
unset USER_PASSWORD
```

4. Jalankan `pnpm dev`, lalu buka <http://localhost:3000/sign-in>.

## Perintah

| Perintah | Fungsi |
|---|---|
| `pnpm lint`, `pnpm typecheck`, `pnpm build` | Pemeriksaan |
| `pnpm test` | Semua test. Butuh `TEST_DATABASE_URL` ke database berakhiran `_test`, **yang isinya akan dihapus** |
| `pnpm db:generate --name <nama>` | Membuat migrasi dari `server/db/schema.ts` |
| `pnpm db:migrate` | Menjalankan migrasi |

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
