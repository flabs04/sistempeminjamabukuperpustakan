import { z } from "zod"

export function emailError(email: string): string | undefined {
  if (!email) {
    return "Masukkan email Anda."
  }
  return z.email().safeParse(email).success ? undefined : "Tulis email dengan format nama@contoh.com."
}

/** What to tell someone whose sign-in failed. Never says whether the email exists. */
export function signInErrorMessage(error: { code?: string; status?: number }): string {
  if (error.code === "ACCOUNT_DISABLED") {
    return "Akun ini dinonaktifkan. Hubungi admin."
  }
  if (error.status === 429) {
    return "Terlalu banyak percobaan masuk. Tunggu satu menit, lalu coba lagi."
  }
  if (error.status === 400 || error.status === 401) {
    return "Email atau kata sandi salah."
  }
  return error.status ? "Server sedang bermasalah. Coba lagi sebentar lagi." : "Tidak dapat terhubung ke server. Periksa koneksi internet Anda, lalu coba lagi."
}
