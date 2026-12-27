import { eq } from "drizzle-orm"

import { parseCode } from "@/lib/barcode"
import type { ScanResult } from "@/lib/schemas/loans"

import { db } from "../db"
import { book, bookCopy, member } from "../db/schema"
import { AppError } from "../errors"
import { getBook } from "./books"
import { listCopies } from "./copies"
import { activeLoanOf, memberStanding } from "./loans"

const unknown = (message: string) => new AppError(404, "BARCODE_UNKNOWN", message)

/** SCN-1 to SCN-3: what a scanned or typed code is. The shape picks the table; the database decides whether it exists. */
export async function scan(text: string): Promise<ScanResult> {
  const code = parseCode(text)
  if (code.kind === "member") {
    const [found] = await db().select({ id: member.id }).from(member).where(eq(member.code, code.value))
    if (!found) throw unknown(`Kartu ${code.value} tidak terdaftar sebagai anggota.`)
    return { kind: "member", member: (await memberStanding(db(), found.id)).member }
  }
  if (code.kind === "copy") {
    const [found] = await db().select({ id: bookCopy.id }).from(bookCopy).where(eq(bookCopy.barcode, code.value))
    if (!found) throw unknown(`Kode ${code.value} tidak ada di koleksi.`)
    const { rows } = await listCopies({ page: 1, pageSize: 1, search: "", sort: [], filters: { id: [found.id], book: [], shelf: [], status: [] } })
    return { kind: "copy", copy: rows[0], loan: await activeLoanOf(found.id) }
  }
  if (code.kind === "isbn") {
    const [found] = await db().select({ id: book.id }).from(book).where(eq(book.isbn13, code.value))
    return { kind: "isbn", isbn13: code.value, book: found ? await getBook(found.id) : null }
  }
  throw unknown(`Kode "${code.value}" tidak dikenal. Kode buku berawalan BK, kartu anggota berawalan AG.`)
}
