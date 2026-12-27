import { z } from "zod"

import { id, optionalText, requiredText } from "./common"

export const PAYMENT_METHODS = ["cash", "transfer", "qris"] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

const amount = z.int("Isi angka bulat.").max(100_000_000)
export const paymentSchema = z.strictObject({
  /** Made by the browser once per form, so a retry cannot pay twice. */
  paymentId: id,
  amount: amount.min(1, "Isi jumlah pembayaran."),
  method: z.enum(PAYMENT_METHODS),
  note: optionalText(200),
})
/** DND-4: takes back (part of) an earlier payment. `amount` is positive; it is stored negative. */
export const correctionSchema = paymentSchema.extend({ note: requiredText("Alasan", 200) })
export const waiveSchema = z.strictObject({ reason: requiredText("Alasan", 200) })

export interface Fine {
  id: string
  loanId: string
  memberId: string
  memberName: string
  memberCode: string
  bookTitle: string
  barcode: string
  reason: "late" | "damaged" | "lost"
  amount: number
  paid: number
  /** What is still owed; 0 once paid or waived. */
  outstanding: number
  lateDays: number | null
  status: "unpaid" | "paid" | "waived"
  waivedByName: string | null
  waivedReason: string | null
  createdAt: string
}
export interface FinePayment { id: string; amount: number; method: PaymentMethod; note: string | null; receivedByName: string; paidAt: string }
export interface FineDetail extends Fine { payments: FinePayment[] }
