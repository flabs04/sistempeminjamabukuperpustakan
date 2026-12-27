# Skema Database

PostgreSQL 16 atau lebih baru. 28 tabel. SQL di bagian 4 adalah acuan; `server/db/schema.ts` (Drizzle) harus menghasilkan struktur yang sama.

## 1. Relasi

```mermaid
erDiagram
  member_type ||--o{ member : mengatur
  book ||--o{ book_copy : "punya eksemplar"
  book ||--o{ book_author : ditulis
  author ||--o{ book_author : menulis
  category |o--o{ book : mengelompokkan
  publisher |o--o{ book : menerbitkan
  shelf |o--o{ book_copy : menyimpan
  member ||--o{ loan : meminjam
  book_copy ||--o{ loan : dipinjam
  loan ||--o{ fine : menimbulkan
  fine ||--o{ fine_payment : dibayar
  book ||--o{ reservation : dipesan
  member ||--o{ reservation : memesan
  member |o--o{ conversation : mengobrol
  conversation ||--o{ message : berisi
  stock_opname ||--o{ stock_opname_scan : mencatat
```

## 2. Kelompok tabel

| Kelompok | Tabel |
|---|---|
| Auth | `user`, `session`, `account`, `verification` |
| Pengaturan | `library_settings`, `holiday` |
| Anggota | `member_type`, `member` |
| Katalog | `category`, `author`, `publisher`, `shelf`, `book`, `book_author`, `book_copy` |
| Sirkulasi | `loan`, `reservation` |
| Denda | `fine`, `fine_payment` |
| WhatsApp | `wa_status`, `message_template`, `conversation`, `message` |
| Operasional | `visit`, `stock_opname`, `stock_opname_scan`, `notification`, `audit_log` |

## 3. Keputusan penting

| Keputusan | Alasan |
|---|---|
| `book` dan `book_copy` dipisah | ISBN menandai judul; yang dipinjam adalah eksemplar fisik |
| Satu baris `loan` per eksemplar | Tiap buku bisa kembali, diperpanjang, atau hilang sendiri-sendiri. `checkout_id` mengelompokkannya |
| "Telat" tidak disimpan | Dihitung dari `due_on`, jadi tidak pernah basi |
| Tarif denda disalin ke `loan` | Perubahan aturan tidak berlaku mundur |
| Uang `integer` rupiah utuh | Rupiah tidak memakai sen |
| Pembayaran hanya ditambah | Koreksi berupa baris negatif dengan catatan, sehingga riwayat uang utuh |
| `id` pembayaran dibuat klien | Permintaan yang terulang tidak membayar dua kali |
| `conversation.jid` terpisah dari `phone` | Alamat WhatsApp bisa berupa LID, bukan nomor |
| Sesi WhatsApp tidak di sini | Disimpan di SQLite milik worker (ARCHITECTURE bagian 8) |

**Dijaga database:** satu pinjaman aktif per eksemplar, satu reservasi terbuka per judul per anggota, eksemplar yang ditahan sesuai judulnya, satu denda per alasan per pinjaman, pembayaran tidak dobel, pengingat tidak dobel.

**Dijaga service (tidak bisa oleh constraint):**

- `book_copy.status` selalu sesuai dengan `loan` dan `reservation`, diubah dalam transaksi yang sama.
- `fine.member_id` sama dengan `loan.member_id`.
- Total pembayaran tidak melebihi `fine.amount`. Kunci baris `fine` sebelum menambah pembayaran, dan ubah status menjadi `paid` saat lunas.
- Batas pinjam, masa berlaku, dan aturan lain di PRD bagian 5.
- `updated_at` diisi Drizzle (`$onUpdate`).

## 4. SQL

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ===== Enums =====
CREATE TYPE user_role          AS ENUM ('admin', 'librarian', 'viewer');
CREATE TYPE member_status      AS ENUM ('active', 'suspended', 'inactive');
CREATE TYPE copy_status        AS ENUM ('available', 'on_loan', 'on_hold', 'maintenance', 'lost', 'withdrawn');
CREATE TYPE copy_condition     AS ENUM ('good', 'fair', 'damaged');
CREATE TYPE loan_status        AS ENUM ('active', 'returned', 'lost');
CREATE TYPE reservation_status AS ENUM ('waiting', 'ready', 'fulfilled', 'expired', 'cancelled');
CREATE TYPE fine_reason        AS ENUM ('late', 'damaged', 'lost');
CREATE TYPE fine_status        AS ENUM ('unpaid', 'paid', 'waived');
CREATE TYPE payment_method     AS ENUM ('cash', 'transfer', 'qris');
CREATE TYPE wa_state           AS ENUM ('disconnected', 'pairing', 'connected', 'logged_out');
CREATE TYPE message_direction  AS ENUM ('in', 'out');
CREATE TYPE message_source     AS ENUM ('member', 'staff', 'bot', 'system');
CREATE TYPE message_status     AS ENUM ('received', 'queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'cancelled');
CREATE TYPE conversation_mode  AS ENUM ('bot', 'human');
CREATE TYPE opname_status      AS ENUM ('open', 'closed');

-- ===== Auth (Better Auth core tables; regenerate with its CLI when upgrading) =====
CREATE TABLE "user" (
  id             text PRIMARY KEY,
  name           text NOT NULL,
  email          text NOT NULL UNIQUE,
  email_verified boolean NOT NULL DEFAULT false,
  image          text,
  role           user_role NOT NULL DEFAULT 'viewer',
  is_active      boolean NOT NULL DEFAULT true,
  last_sign_in_at timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE session (
  id         text PRIMARY KEY,
  user_id    text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  token      text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX session_user_idx ON session (user_id);
CREATE TABLE account (
  id                       text PRIMARY KEY,
  user_id                  text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  account_id               text NOT NULL,
  provider_id              text NOT NULL,
  access_token             text,
  refresh_token            text,
  id_token                 text,
  access_token_expires_at  timestamptz,
  refresh_token_expires_at timestamptz,
  scope                    text,
  password                 text,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_id, account_id)
);
CREATE TABLE verification (
  id         text PRIMARY KEY,
  identifier text NOT NULL,
  value      text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ===== Settings =====
CREATE TABLE library_settings (
  id                    smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  name                  text NOT NULL,
  address               text,
  phone                 text,
  closed_weekdays       smallint[] NOT NULL DEFAULT '{0}',      -- 0 = Sunday
  max_unpaid_fine       integer NOT NULL DEFAULT 20000 CHECK (max_unpaid_fine >= 0),
  hold_days             smallint NOT NULL DEFAULT 2 CHECK (hold_days > 0),
  reminder_days_before  smallint NOT NULL DEFAULT 1 CHECK (reminder_days_before >= 0),
  wa_send_start         time NOT NULL DEFAULT '08:00',
  wa_send_end           time NOT NULL DEFAULT '17:00',
  wa_daily_limit        smallint NOT NULL DEFAULT 100 CHECK (wa_daily_limit >= 0),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CHECK (wa_send_start < wa_send_end)
);
CREATE TABLE holiday (
  date date PRIMARY KEY,
  name text NOT NULL
);

-- ===== Members =====
CREATE SEQUENCE member_code_seq;
CREATE TABLE member_type (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL UNIQUE,
  loan_limit   smallint NOT NULL CHECK (loan_limit > 0),
  loan_days    smallint NOT NULL CHECK (loan_days > 0),
  max_renewals smallint NOT NULL DEFAULT 1 CHECK (max_renewals >= 0),
  daily_fine   integer  NOT NULL DEFAULT 0 CHECK (daily_fine >= 0),
  max_fine     integer  CHECK (max_fine >= 0)                   -- per loan, NULL = no cap
);
CREATE TABLE member (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code            text NOT NULL UNIQUE DEFAULT 'AG' || lpad(nextval('member_code_seq')::text, 6, '0'),
  member_type_id  uuid NOT NULL REFERENCES member_type(id),
  name            text NOT NULL,
  identity_number text UNIQUE,                                  -- NIS / NIM / NIP
  class_or_unit   text,
  email           text,
  phone           text UNIQUE CHECK (phone ~ '^62[0-9]{8,13}$'),
  address         text,
  photo_path      text,
  status          member_status NOT NULL DEFAULT 'active',
  expires_on      date,
  wa_opt_in_at    timestamptz,                                  -- NULL = never send automatic WA
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX member_name_trgm ON member USING gin (name gin_trgm_ops);

-- ===== Catalog =====
CREATE TABLE category  (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, ddc_code text);
CREATE TABLE author    (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE);
CREATE TABLE publisher (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE);
CREATE TABLE shelf     (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, location text);

CREATE TABLE book (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  isbn13       text UNIQUE CHECK (isbn13 ~ '^97[89][0-9]{10}$'), -- NULL for books without ISBN
  title        text NOT NULL,
  subtitle     text,
  category_id  uuid REFERENCES category(id),
  publisher_id uuid REFERENCES publisher(id),
  publish_year smallint CHECK (publish_year BETWEEN 1000 AND 2100),
  edition      text,
  language     text NOT NULL DEFAULT 'id',
  page_count   integer CHECK (page_count > 0),
  call_number  text,
  synopsis     text,
  cover_path   text,
  archived_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX book_title_trgm ON book USING gin (title gin_trgm_ops);
CREATE INDEX book_category_idx ON book (category_id);
CREATE TABLE book_author (
  book_id   uuid NOT NULL REFERENCES book(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES author(id),
  position  smallint NOT NULL DEFAULT 1,
  PRIMARY KEY (book_id, author_id)
);
CREATE INDEX book_author_author_idx ON book_author (author_id);

CREATE SEQUENCE copy_barcode_seq;
CREATE TABLE book_copy (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id     uuid NOT NULL REFERENCES book(id),
  barcode     text NOT NULL UNIQUE DEFAULT 'BK' || lpad(nextval('copy_barcode_seq')::text, 6, '0'),
  shelf_id    uuid REFERENCES shelf(id),
  status      copy_status NOT NULL DEFAULT 'available',
  condition   copy_condition NOT NULL DEFAULT 'good',
  price       integer CHECK (price >= 0),                       -- replacement cost, rupiah
  acquired_on date,
  notes       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, book_id)
);
CREATE INDEX book_copy_book_idx ON book_copy (book_id, status);

-- ===== Circulation =====
CREATE TABLE loan (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  checkout_id    uuid NOT NULL,                                 -- groups copies borrowed together; idempotency key
  member_id      uuid NOT NULL REFERENCES member(id),
  copy_id        uuid NOT NULL REFERENCES book_copy(id),
  status         loan_status NOT NULL DEFAULT 'active',
  loaned_at      timestamptz NOT NULL DEFAULT now(),
  due_on         date NOT NULL,
  returned_at    timestamptz,
  renewal_count  smallint NOT NULL DEFAULT 0 CHECK (renewal_count >= 0),
  daily_fine     integer NOT NULL CHECK (daily_fine >= 0),      -- snapshot of the rule at checkout
  max_fine       integer CHECK (max_fine >= 0),                 -- snapshot
  loaned_by      text NOT NULL REFERENCES "user"(id),
  returned_by    text REFERENCES "user"(id),
  UNIQUE (checkout_id, copy_id),
  CHECK ((status = 'returned') = (returned_at IS NOT NULL))
);
CREATE UNIQUE INDEX loan_one_active_per_copy ON loan (copy_id) WHERE status = 'active';
CREATE INDEX loan_member_idx ON loan (member_id, status);
CREATE INDEX loan_loaned_at_idx ON loan (loaned_at);
CREATE INDEX loan_returned_at_idx ON loan (returned_at);
CREATE INDEX loan_due_idx ON loan (due_on) WHERE status = 'active';

CREATE TABLE reservation (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id    uuid NOT NULL REFERENCES book(id),
  member_id  uuid NOT NULL REFERENCES member(id),
  copy_id    uuid,                                              -- set when a copy is held
  status     reservation_status NOT NULL DEFAULT 'waiting',
  created_at timestamptz NOT NULL DEFAULT now(),                -- queue order
  expires_on date,
  closed_at  timestamptz,
  FOREIGN KEY (copy_id, book_id) REFERENCES book_copy (id, book_id),
  CHECK (status <> 'ready' OR (copy_id IS NOT NULL AND expires_on IS NOT NULL))
);
CREATE UNIQUE INDEX reservation_one_open ON reservation (book_id, member_id) WHERE status IN ('waiting', 'ready');
CREATE UNIQUE INDEX reservation_one_hold ON reservation (copy_id) WHERE status = 'ready';
CREATE INDEX reservation_queue_idx ON reservation (book_id, created_at) WHERE status = 'waiting';

-- ===== Fines =====
CREATE TABLE fine (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id       uuid NOT NULL REFERENCES loan(id),
  member_id     uuid NOT NULL REFERENCES member(id),
  reason        fine_reason NOT NULL,
  amount        integer NOT NULL CHECK (amount > 0),
  late_days     smallint CHECK (late_days > 0),
  status        fine_status NOT NULL DEFAULT 'unpaid',
  waived_by     text REFERENCES "user"(id),
  waived_reason text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (loan_id, reason),
  CHECK (status <> 'waived' OR (waived_by IS NOT NULL AND waived_reason IS NOT NULL))
);
CREATE INDEX fine_unpaid_idx ON fine (member_id) WHERE status = 'unpaid';
CREATE TABLE fine_payment (
  id          uuid PRIMARY KEY,                                 -- client-generated: a retry cannot pay twice
  fine_id     uuid NOT NULL REFERENCES fine(id),
  amount      integer NOT NULL CHECK (amount <> 0),             -- negative = correction, never edit or delete
  method      payment_method NOT NULL,
  note        text,
  received_by text NOT NULL REFERENCES "user"(id),
  paid_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (amount > 0 OR note IS NOT NULL)
);
CREATE INDEX fine_payment_fine_idx ON fine_payment (fine_id);

-- ===== WhatsApp =====
CREATE TABLE wa_status (
  id              smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  state           wa_state NOT NULL DEFAULT 'disconnected',
  should_connect  boolean NOT NULL DEFAULT false,               -- dashboard writes, worker obeys
  sending_paused  boolean NOT NULL DEFAULT false,               -- kill switch
  phone           text,
  qr              text,
  qr_expires_at   timestamptz,
  heartbeat_at    timestamptz,
  last_error      text,
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE message_template (
  key        text PRIMARY KEY,
  body       text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE conversation (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jid             text NOT NULL UNIQUE,                         -- may be a LID, not a phone number
  phone           text,
  member_id       uuid REFERENCES member(id) ON DELETE SET NULL,
  display_name    text,
  mode            conversation_mode NOT NULL DEFAULT 'bot',
  assigned_to     text REFERENCES "user"(id),
  unread_count    integer NOT NULL DEFAULT 0 CHECK (unread_count >= 0),
  last_message_at timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX conversation_recent_idx ON conversation (last_message_at DESC NULLS LAST);
CREATE INDEX conversation_member_idx ON conversation (member_id);
CREATE TABLE message (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  direction       message_direction NOT NULL,
  source          message_source NOT NULL,
  sent_by         text REFERENCES "user"(id),
  body            text NOT NULL,
  status          message_status NOT NULL,
  wa_message_id   text,
  dedupe_key      text UNIQUE,                                  -- e.g. due:<loan_id>:2026-12-28
  send_after      timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz,                                  -- stale reminders are cancelled, not sent late
  attempts        smallint NOT NULL DEFAULT 0,
  error           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  sent_at         timestamptz,
  UNIQUE (conversation_id, wa_message_id),
  CHECK ((direction = 'in') = (source = 'member')),
  CHECK ((direction = 'in') = (status = 'received'))
);
CREATE INDEX message_thread_idx ON message (conversation_id, created_at);
CREATE INDEX message_outbox_idx ON message (send_after) WHERE status = 'queued';

-- ===== Operations =====
CREATE TABLE visit (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id  uuid REFERENCES member(id),
  guest_name text,
  purpose    text,
  visited_at timestamptz NOT NULL DEFAULT now(),
  CHECK (member_id IS NOT NULL OR guest_name IS NOT NULL)
);
CREATE INDEX visit_time_idx ON visit (visited_at);
CREATE TABLE stock_opname (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  shelf_id   uuid REFERENCES shelf(id),                         -- NULL = whole library
  status     opname_status NOT NULL DEFAULT 'open',
  started_by text NOT NULL REFERENCES "user"(id),
  started_at timestamptz NOT NULL DEFAULT now(),
  closed_at  timestamptz
);
CREATE TABLE stock_opname_scan (
  opname_id  uuid NOT NULL REFERENCES stock_opname(id) ON DELETE CASCADE,
  copy_id    uuid NOT NULL REFERENCES book_copy(id),
  scanned_by text NOT NULL REFERENCES "user"(id),
  scanned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (opname_id, copy_id)
);
CREATE TABLE notification (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  title      text NOT NULL,
  body       text,
  href       text,
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_user_idx ON notification (user_id, created_at DESC);
CREATE TABLE audit_log (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    text REFERENCES "user"(id),                        -- NULL = system
  action     text NOT NULL,                                     -- loan.checkout, fine.waive, ...
  entity     text NOT NULL,
  entity_id  text NOT NULL,
  data       jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_entity_idx ON audit_log (entity, entity_id);
```

## 5. Data awal

```sql
INSERT INTO library_settings (name) VALUES ('Perpustakaan');
INSERT INTO wa_status DEFAULT VALUES;
INSERT INTO member_type (name, loan_limit, loan_days, max_renewals, daily_fine) VALUES
  ('Siswa/Mahasiswa', 3, 7, 1, 500),
  ('Guru/Dosen/Staf', 5, 14, 2, 500);
INSERT INTO message_template (key, body) VALUES
  ('loan_due_soon', 'Halo {nama}, buku "{judul}" jatuh tempo {tanggal}. Balas PERPANJANG {kode} untuk memperpanjang, atau STOP untuk berhenti menerima pesan ini.'),
  ('loan_overdue', 'Halo {nama}, buku "{judul}" sudah lewat jatuh tempo sejak {tanggal}. Mohon dikembalikan ke {perpustakaan}.'),
  ('reservation_ready', 'Halo {nama}, buku pesananmu "{judul}" sudah siap. Ambil sebelum {tanggal}.');
```

## 6. Query acuan

Pinjaman telat beserta sisa denda anggota:

```sql
SELECT l.id, m.name, b.title, c.barcode, l.due_on,
       coalesce(f.outstanding, 0) AS outstanding_fine
FROM loan l
JOIN member m    ON m.id = l.member_id
JOIN book_copy c ON c.id = l.copy_id
JOIN book b      ON b.id = c.book_id
LEFT JOIN LATERAL (
  SELECT sum(fi.amount - coalesce((SELECT sum(p.amount) FROM fine_payment p WHERE p.fine_id = fi.id), 0)) AS outstanding
  FROM fine fi WHERE fi.member_id = m.id AND fi.status = 'unpaid'
) f ON true
WHERE l.status = 'active' AND l.due_on < (now() AT TIME ZONE 'Asia/Jakarta')::date
ORDER BY l.due_on;
```

Worker mengambil satu pesan:

```sql
UPDATE message SET status = 'sending', attempts = attempts + 1
WHERE id = (
  SELECT id FROM message
  WHERE status = 'queued' AND send_after <= now()
    AND (expires_at IS NULL OR expires_at > now())
  ORDER BY (source = 'system'), send_after
  LIMIT 1 FOR UPDATE SKIP LOCKED
)
RETURNING *;
```

`source = 'system'` bernilai false untuk balasan petugas dan asisten, sehingga keduanya didahulukan. Saat jam tutup, batas harian habis, atau pengiriman dijeda, worker menambahkan filter yang sesuai.

## 7. Penyimpanan data

| Data | Disimpan |
|---|---|
| Pinjaman, denda, pembayaran, log audit | Selamanya |
| Isi chat | 12 bulan |
| Notifikasi | 90 hari |
| Anggota keluar | `inactive`; data kontak dikosongkan atas permintaan, riwayat pinjaman tetap ada |
