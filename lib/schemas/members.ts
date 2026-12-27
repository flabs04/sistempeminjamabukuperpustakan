import { z } from "zod"

import { day, id, optionalText, requiredText, rupiah } from "./common"

export const MEMBER_STATUSES = ["active", "suspended", "inactive"] as const
export type MemberStatus = (typeof MEMBER_STATUSES)[number]

/** Accepts 0812…, +62 812… or 62812… and stores 62812…. */
const phone = z
  .string()
  .trim()
  .transform((text, context) => {
    if (!text) return null
    const digits = text.replace(/[\s().+-]/g, "").replace(/^0/, "62")
    if (!/^62[0-9]{8,13}$/.test(digits)) context.addIssue({ code: "custom", message: "Nomor tidak valid. Contoh: 081234567890." })
    return digits
  })
  .nullable()

export const memberSchema = z.strictObject({
  name: requiredText("Nama", 150),
  memberTypeId: id,
  identityNumber: optionalText(50),
  classOrUnit: optionalText(100),
  email: z.string().trim().toLowerCase().pipe(z.union([z.literal(""), z.email("Format email tidak valid.")])).transform((text) => text || null).nullable(),
  phone,
  address: optionalText(500),
  expiresOn: day.nullable(),
  /** ANG-3: the member agreed to automatic WhatsApp messages. */
  waOptIn: z.boolean(),
})
export const updateMemberSchema = memberSchema.extend({ status: z.enum(MEMBER_STATUSES) }).partial()
export type MemberInput = z.infer<typeof memberSchema>
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>

export const memberTypeSchema = z.strictObject({
  name: requiredText("Nama", 100),
  loanLimit: z.int().min(1, "Minimal 1.").max(100, "Maksimal 100."),
  loanDays: z.int().min(1, "Minimal 1.").max(365, "Maksimal 365."),
  maxRenewals: z.int().min(0, "Minimal 0.").max(20, "Maksimal 20."),
  dailyFine: rupiah,
  maxFine: rupiah.nullable(),
})
export type MemberTypeInput = z.infer<typeof memberTypeSchema>

/** The WhatsApp settings of the same table arrive in phase 2. */
export const librarySettingsSchema = z.strictObject({
  name: requiredText("Nama perpustakaan", 100),
  address: optionalText(500),
  phone: optionalText(50),
  closedWeekdays: z.array(z.int().min(0).max(6)).max(6, "Perpustakaan harus buka minimal satu hari."),
  maxUnpaidFine: rupiah,
  holdDays: z.int().min(1, "Minimal 1.").max(30, "Maksimal 30."),
})
export type LibrarySettings = z.infer<typeof librarySettingsSchema>

export const holidaySchema = z.strictObject({ date: day, name: requiredText("Nama", 100) })
/** `id` repeats the date, because Kit records need one. */
export interface Holiday { id: string; date: string; name: string }

export interface MemberType extends MemberTypeInput { id: string; memberCount: number }

export interface Member {
  id: string
  code: string
  name: string
  memberTypeId: string
  memberTypeName: string
  identityNumber: string | null
  classOrUnit: string | null
  email: string | null
  phone: string | null
  address: string | null
  status: MemberStatus
  expiresOn: string | null
  waOptInAt: string | null
  createdAt: string
  activeLoans: number
  overdueLoans: number
  /** Whole rupiah still owed. */
  unpaidFines: number
}
