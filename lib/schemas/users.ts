import { z } from "zod"

import { ROLES, type Role } from "@/lib/roles"

export const PASSWORD_MINIMUM = 10

const name = z.string().trim().min(1, "Nama wajib diisi.").max(100, "Nama maksimal 100 karakter.")
const email = z.string().trim().toLowerCase().pipe(z.email("Format email tidak valid."))
const password = z.string().min(PASSWORD_MINIMUM, `Kata sandi minimal ${PASSWORD_MINIMUM} karakter.`).max(128, "Kata sandi maksimal 128 karakter.")
const role = z.enum(ROLES, "Pilih peran.")

export const createUserSchema = z.strictObject({ name, email, password, role })
export const updateUserSchema = z.strictObject({ name, email, role, isActive: z.boolean() }).partial()
export const setPasswordSchema = z.strictObject({ password })

export type CreateUserInput = z.infer<typeof createUserSchema>
export type UpdateUserInput = z.infer<typeof updateUserSchema>

/** A staff account as the API returns it. */
export interface StaffUser {
  id: string
  name: string
  email: string
  role: Role
  isActive: boolean
  createdAt: string
  lastSignInAt: string | null
}
