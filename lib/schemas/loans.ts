import { z } from "zod"

import type { Book, Copy } from "./catalog"
import { day, id, rupiah } from "./common"

export const checkoutSchema = z.strictObject({
  /** Made by the browser once per basket, so a retry returns the first result. */
  checkoutId: id,
  memberId: id,
  copyIds: z.array(id).min(1, "Scan minimal satu buku.").max(50).refine((ids) => new Set(ids).size === ids.length, "Buku yang sama ter-scan dua kali."),
})
export const returnSchema = z
  .strictObject({ barcode: z.string().trim().min(1), condition: z.enum(["good", "fair", "damaged"]).optional(), damageFee: rupiah.optional() })
  .refine((input) => !input.damageFee || input.condition === "damaged", { path: ["damageFee"], message: "Biaya kerusakan hanya untuk buku rusak." })
/** The due day on screen, so repeating a lost request cannot renew twice. */
export const renewSchema = z.strictObject({ dueOn: day })
export const markLostSchema = z.strictObject({ fee: rupiah })

export type CheckoutInput = z.infer<typeof checkoutSchema>
export type ReturnInput = z.infer<typeof returnSchema>

export interface Loan {
  id: string
  checkoutId: string
  status: "active" | "returned" | "lost"
  memberId: string
  memberName: string
  memberCode: string
  bookId: string
  bookTitle: string
  copyId: string
  barcode: string
  /** The copy's replacement cost, the suggested fee when it is lost. */
  copyPrice: number | null
  loanedAt: string
  dueOn: string
  returnedAt: string | null
  renewalCount: number
  /** Open days late: until today while active, until the return otherwise. */
  lateDays: number
  /** Late fine so far while active; what was charged otherwise. */
  lateFine: number
}

/** Why a member may not borrow right now (BR-1 to BR-3). */
export interface Block { code: "MEMBER_INACTIVE" | "MEMBER_EXPIRED" | "LOAN_LIMIT_REACHED" | "HAS_OVERDUE" | "FINE_LIMIT_REACHED"; message: string }

export interface ScannedMember {
  id: string
  code: string
  name: string
  memberTypeName: string
  classOrUnit: string | null
  activeLoans: number
  loanLimit: number
  unpaidFines: number
  /** The due day of a book borrowed today. */
  dueOn: string
  blocks: Block[]
}

/** `GET /api/scan/:code`. An unknown code answers 404 BARCODE_UNKNOWN. */
export type ScanResult =
  | { kind: "member"; member: ScannedMember }
  | { kind: "copy"; copy: Copy; loan: Loan | null }
  | { kind: "isbn"; isbn13: string; book: Book | null }

export interface ReturnResult { loan: Loan; fines: { reason: "late" | "damaged"; amount: number }[]; copyStatus: Copy["status"] }
