import { describe, expect, it } from "vitest"

import { emailError, signInErrorMessage } from "./validate"

describe("emailError", () => {
  it("accepts a valid address and explains the rest", () => {
    expect(emailError("petugas@example.com")).toBeUndefined()
    expect(emailError("")).toBe("Masukkan email Anda.")
    expect(emailError("petugas@")).toContain("format")
  })
})

describe("signInErrorMessage", () => {
  it.each([
    [{ status: 401, code: "INVALID_EMAIL_OR_PASSWORD" }, "Email atau kata sandi salah."],
    [{ status: 403, code: "ACCOUNT_DISABLED" }, "Akun ini dinonaktifkan. Hubungi admin."],
    [{ status: 429 }, "Terlalu banyak percobaan masuk. Tunggu satu menit, lalu coba lagi."],
    [{ status: 500 }, "Server sedang bermasalah. Coba lagi sebentar lagi."],
    [{}, "Tidak dapat terhubung ke server. Periksa koneksi internet Anda, lalu coba lagi."],
  ])("%o", (error, message) => {
    expect(signInErrorMessage(error)).toBe(message)
  })
})
