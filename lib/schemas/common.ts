import { z } from "zod"

/** Trimmed text where an empty field means "not filled in". */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maksimal ${max} karakter.`)
    .transform((text) => text || null)
    .nullable()

export const requiredText = (label: string, max: number) => z.string().trim().min(1, `${label} wajib diisi.`).max(max, `Maksimal ${max} karakter.`)

/** Whole rupiah. The limit keeps sums far inside a Postgres integer. */
export const rupiah = z.int("Isi angka bulat.").min(0, "Tidak boleh kurang dari 0.").max(100_000_000, "Maksimal Rp 100.000.000.")

export const day = z.iso.date("Tanggal tidak valid.")
export const id = z.uuid("Pilihan tidak valid.")
