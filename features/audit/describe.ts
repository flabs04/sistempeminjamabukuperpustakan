import { METHOD_LABELS } from "@/features/fines/fine-parts"
import { formatRupiah } from "@/lib/format"
import type { PaymentMethod } from "@/lib/schemas/fines"

/** One row of `GET /api/audit`. */
export interface AuditEntry {
  id: string
  /** Null for the command line and scheduled work. */
  userName: string | null
  action: string
  /** The record's current name, or null when it is gone or has none. */
  label: string | null
  data: Record<string, unknown> | null
  createdAt: string
}

const ACTIONS: Record<string, string> = {
  "book.create": "Menambah buku",
  "book.update": "Mengubah buku",
  "book.delete": "Menghapus buku",
  "copy.create": "Menambah eksemplar",
  "copy.update": "Mengubah eksemplar",
  "copy.delete": "Menghapus eksemplar",
  "category.create": "Menambah kategori",
  "category.update": "Mengubah kategori",
  "category.delete": "Menghapus kategori",
  "shelf.create": "Menambah rak",
  "shelf.update": "Mengubah rak",
  "shelf.delete": "Menghapus rak",
  "member.create": "Menambah anggota",
  "member.update": "Mengubah anggota",
  "member.delete": "Menghapus anggota",
  "member_type.create": "Menambah jenis anggota",
  "member_type.update": "Mengubah jenis anggota",
  "member_type.delete": "Menghapus jenis anggota",
  "loan.checkout": "Meminjamkan buku",
  "loan.return": "Menerima pengembalian",
  "loan.renew": "Memperpanjang pinjaman",
  "loan.mark_lost": "Menandai buku hilang",
  "fine.payment": "Menerima pembayaran denda",
  "fine.correction": "Mengoreksi pembayaran denda",
  "fine.waive": "Membebaskan denda",
  "holiday.create": "Menambah hari libur",
  "holiday.delete": "Menghapus hari libur",
  "settings.update": "Mengubah aturan perpustakaan",
  "user.create": "Menambah pengguna",
  "user.update": "Mengubah pengguna",
  "user.set_password": "Mengatur ulang kata sandi",
}

/** The part of an action before the dot, for the filter. */
export const ACTION_GROUPS = [
  { value: "loan", label: "Peminjaman" },
  { value: "fine", label: "Denda" },
  { value: "book", label: "Buku" },
  { value: "copy", label: "Eksemplar" },
  { value: "category", label: "Kategori" },
  { value: "shelf", label: "Rak" },
  { value: "member", label: "Anggota" },
  { value: "member_type", label: "Jenis anggota" },
  { value: "holiday", label: "Hari libur" },
  { value: "settings", label: "Aturan" },
  { value: "user", label: "Pengguna" },
]

/** What happened, to which record, and the detail worth reading. Unknown actions keep their raw name. */
export function describe({ action, label, data }: AuditEntry): { title: string; target: string | null; detail: string | null } {
  const text = (key: string) => (typeof data?.[key] === "string" ? (data[key] as string) : null)
  const detail = [
    typeof data?.amount === "number" && formatRupiah(data.amount),
    action.startsWith("fine.") && METHOD_LABELS[text("method") as PaymentMethod],
    Array.isArray(data?.barcodes) && data.barcodes.join(", "),
    text("reason") ?? text("note"),
  ].filter(Boolean)
  return {
    title: ACTIONS[action] ?? action,
    // A deleted record has no name of its own any more, but the log kept it.
    target: label ?? text("name") ?? text("title") ?? text("barcode") ?? text("code"),
    detail: detail.join(" · ") || null,
  }
}

