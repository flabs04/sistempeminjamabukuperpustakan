import { z } from "zod"

import { normalizeIsbn } from "@/lib/barcode"

import { day, id, optionalText, requiredText, rupiah } from "./common"

export const COPY_STATUSES = ["available", "on_loan", "on_hold", "maintenance", "lost", "withdrawn"] as const
export type CopyStatus = (typeof COPY_STATUSES)[number]
export const COPY_CONDITIONS = ["good", "fair", "damaged"] as const
export type CopyCondition = (typeof COPY_CONDITIONS)[number]

const isbn = z
  .string()
  .trim()
  .transform((text, context) => {
    if (!text) return null
    const isbn13 = normalizeIsbn(text)
    if (!isbn13) context.addIssue({ code: "custom", message: "ISBN tidak valid. Periksa angkanya." })
    return isbn13
  })
  .nullable()

/** Authors and the publisher are names: existing ones are reused, new ones are created. */
export const bookSchema = z.strictObject({
  isbn13: isbn,
  title: requiredText("Judul", 300),
  subtitle: optionalText(300),
  authors: z.array(requiredText("Penulis", 200)).max(20, "Maksimal 20 penulis."),
  publisher: optionalText(200),
  categoryId: id.nullable(),
  publishYear: z.int().min(1000, "Tahun tidak valid.").max(2100, "Tahun tidak valid.").nullable(),
  edition: optionalText(100),
  language: requiredText("Bahasa", 20),
  pageCount: z.int().min(1, "Minimal 1 halaman.").max(100_000).nullable(),
  callNumber: optionalText(50),
  synopsis: optionalText(5000),
})
export const updateBookSchema = bookSchema.partial().extend({ archived: z.boolean().optional() })
export type BookInput = z.infer<typeof bookSchema>
export type UpdateBookInput = z.infer<typeof updateBookSchema>

export const createCopiesSchema = z.strictObject({
  count: z.int().min(1, "Minimal 1 eksemplar.").max(100, "Maksimal 100 eksemplar sekali tambah."),
  shelfId: id.nullable(),
  condition: z.enum(COPY_CONDITIONS),
  price: rupiah.nullable(),
  acquiredOn: day.nullable(),
  notes: optionalText(500),
})
/** Loans and reservations own the other statuses. */
export const updateCopySchema = createCopiesSchema.omit({ count: true }).extend({ status: z.enum(["available", "maintenance", "lost", "withdrawn"]) }).partial()

export const categorySchema = z.strictObject({ name: requiredText("Nama", 100), ddcCode: optionalText(20) })
export const shelfSchema = z.strictObject({ code: requiredText("Kode", 30), location: optionalText(200) })

export interface Category { id: string; name: string; ddcCode: string | null; bookCount: number }
export interface Shelf { id: string; code: string; location: string | null; copyCount: number }

export interface Book {
  id: string
  isbn13: string | null
  title: string
  subtitle: string | null
  authors: string[]
  publisher: string | null
  categoryId: string | null
  categoryName: string | null
  publishYear: number | null
  edition: string | null
  language: string
  pageCount: number | null
  callNumber: string | null
  synopsis: string | null
  coverUrl: string | null
  archivedAt: string | null
  createdAt: string
  /** Copies still owned: every status except lost and withdrawn. */
  copyCount: number
  availableCount: number
}

export interface Copy {
  id: string
  bookId: string
  bookTitle: string
  callNumber: string | null
  barcode: string
  shelfId: string | null
  shelfCode: string | null
  status: CopyStatus
  condition: CopyCondition
  price: number | null
  acquiredOn: string | null
  notes: string | null
  createdAt: string
}
