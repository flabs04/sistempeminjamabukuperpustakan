"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { KeyRoundIcon, UserIcon } from "lucide-react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { PasswordInput } from "@/features/auth/password-input"
import { FormAlert, FormField } from "@/features/users/form-parts"
import { SettingsCard } from "@/kit/settings/section"
import { authClient } from "@/lib/auth-client"
import { ROLE_LABELS, type CurrentUser } from "@/lib/roles"
import { PASSWORD_MINIMUM, setPasswordSchema } from "@/lib/schemas/users"

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Masukkan kata sandi saat ini."),
    newPassword: setPasswordSchema.shape.password,
    repeatPassword: z.string().min(1, "Ulangi kata sandi baru."),
  })
  .refine((input) => input.newPassword === input.repeatPassword, { path: ["repeatPassword"], message: "Kedua kata sandi baru tidak sama." })

function ChangePasswordForm({ email }: { email: string }) {
  const form = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", repeatPassword: "" },
  })
  const { errors, isSubmitting } = form.formState

  const submit = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    const fail = (message: string) => form.setError("root", { type: "server", message })
    try {
      const { error } = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true })
      if (!error) {
        form.reset()
        toast.add({ type: "success", title: "Kata sandi diganti", description: "Perangkat lain sudah dikeluarkan." })
      } else if (error.code === "INVALID_PASSWORD") {
        form.setError("currentPassword", { type: "server", message: "Kata sandi saat ini salah." }, { shouldFocus: true })
      } else if (error.status === 401) {
        fail("Sesi Anda berakhir. Silakan masuk lagi.")
      } else if (error.status === 429) {
        fail("Terlalu banyak percobaan. Tunggu sebentar, lalu coba lagi.")
      } else {
        fail("Kata sandi belum diganti karena server bermasalah. Coba lagi.")
      }
    } catch {
      fail("Tidak dapat terhubung ke server. Periksa koneksi Anda.")
    }
  })

  return (
    // POST, so a submit before the page is interactive never puts a password in the address.
    <form method="post" noValidate onSubmit={submit} className="flex max-w-md flex-col gap-4">
      <FormAlert message={errors.root?.message} />
      {/* Tells password managers which account this password belongs to. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <FieldGroup className="gap-4">
        <FormField label="Kata sandi saat ini" error={errors.currentPassword?.message}>
          {(control) => <PasswordInput {...control} {...form.register("currentPassword")} autoComplete="current-password" />}
        </FormField>
        <FormField label="Kata sandi baru" error={errors.newPassword?.message} description={`Minimal ${PASSWORD_MINIMUM} karakter.`}>
          {(control) => <PasswordInput {...control} {...form.register("newPassword")} autoComplete="new-password" />}
        </FormField>
        <FormField label="Ulangi kata sandi baru" error={errors.repeatPassword?.message}>
          {(control) => <PasswordInput {...control} {...form.register("repeatPassword")} autoComplete="new-password" />}
        </FormField>
      </FieldGroup>
      <Button type="submit" size="lg" className="w-fit max-md:h-11" disabled={isSubmitting}>
        {isSubmitting && <Spinner data-icon="inline-start" aria-hidden />}
        Ganti kata sandi
      </Button>
    </form>
  )
}

export function AccountPage({ user }: { user: CurrentUser }) {
  const details = [
    { label: "Nama", value: user.name },
    { label: "Email", value: user.email },
    { label: "Peran", value: ROLE_LABELS[user.role] },
  ]
  return (
    <>
      <SettingsCard
        icon={UserIcon}
        title="Data akun"
        description={user.role === "admin" ? "Ubah nama atau email Anda lewat menu Pengguna." : "Hanya admin yang dapat mengubah data ini."}
      >
        <dl className="grid gap-4 sm:grid-cols-3">
          {details.map(({ label, value }) => (
            <div key={label} className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-sm font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </SettingsCard>
      <SettingsCard icon={KeyRoundIcon} title="Kata sandi" description="Setelah diganti, semua perangkat lain dikeluarkan. Perangkat ini tetap masuk.">
        <ChangePasswordForm email={user.email} />
      </SettingsCard>
    </>
  )
}
