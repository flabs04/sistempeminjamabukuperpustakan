"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useIsMutating } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldGroup } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { PasswordInput } from "@/features/auth/password-input"
import { useKitMutation } from "@/kit/data/hooks"
import { adapter } from "@/lib/data"
import { request } from "@/lib/http-adapter"
import { ROLE_LABELS, ROLES } from "@/lib/roles"
import { createUserSchema, PASSWORD_MINIMUM, setPasswordSchema, type CreateUserInput, type StaffUser } from "@/lib/schemas/users"

import { FormAlert, FormField, showApiError } from "./form-parts"
import { formatDay, formatLastSeen } from "./user-parts"

export type UserDialog = { kind: "create" } | { kind: "edit" | "password" | "status"; user: StaffUser }

const editUserSchema = createUserSchema.omit({ password: true })

const PASSWORD_HELP = `Minimal ${PASSWORD_MINIMUM} karakter. Sampaikan langsung kepada orangnya; kata sandi ini tidak dikirim otomatis.`

const ROLE_OPTIONS = ROLES.map((role) => (
  <NativeSelectOption key={role} value={role}>
    {ROLE_LABELS[role]}
  </NativeSelectOption>
))

const SELECT_CLASS = "w-full [&_select]:h-9"

function FormFooter({ saving, submit }: { saving: boolean; submit: string }) {
  return (
    <DialogFooter>
      <DialogClose disabled={saving} render={<Button type="button" variant="outline" size="lg" />}>
        Batal
      </DialogClose>
      <Button type="submit" size="lg" disabled={saving}>
        {saving && <Spinner data-icon="inline-start" aria-hidden />}
        {submit}
      </Button>
    </DialogFooter>
  )
}

function CreateForm({ onDone }: { onDone: () => void }) {
  const form = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { name: "", email: "", role: "librarian", password: "" },
  })
  const { errors, isSubmitting } = form.formState
  // Not adapter.create: the password goes in but is not part of the record.
  const create = useKitMutation((input: CreateUserInput) => request<StaffUser>("/api/users", "POST", input), {
    success: (user) => ({ title: `${user.name} ditambahkan`, description: "Akunnya sudah bisa dipakai untuk masuk." }),
    invalidate: ["users"],
  })
  const submit = form.handleSubmit(async (input) => {
    try {
      await create.mutateAsync(input)
      onDone()
    } catch (error) {
      showApiError(form, error)
    }
  })

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Tambah pengguna</DialogTitle>
        <DialogDescription>Buat akun untuk orang yang bekerja dengan aplikasi ini. Anggota perpustakaan tidak memerlukan akun.</DialogDescription>
      </DialogHeader>
      <FormAlert message={errors.root?.message} />
      <FieldGroup className="gap-4">
        <FormField label="Nama" error={errors.name?.message}>
          {(control) => <Input {...control} {...form.register("name")} className="h-9" autoComplete="off" maxLength={100} />}
        </FormField>
        <FormField label="Email" error={errors.email?.message}>
          {(control) => <Input {...control} {...form.register("email")} className="h-9" type="email" autoComplete="off" />}
        </FormField>
        <FormField label="Peran" error={errors.role?.message}>
          {(control) => (
            <NativeSelect {...control} {...form.register("role")} className={SELECT_CLASS}>
              {ROLE_OPTIONS}
            </NativeSelect>
          )}
        </FormField>
        <FormField label="Kata sandi awal" error={errors.password?.message} description={PASSWORD_HELP}>
          {(control) => <PasswordInput {...control} {...form.register("password")} autoComplete="new-password" />}
        </FormField>
      </FieldGroup>
      <FormFooter saving={isSubmitting} submit="Tambah pengguna" />
    </form>
  )
}

function EditForm({ user, isSelf, onDone }: { user: StaffUser; isSelf: boolean; onDone: () => void }) {
  const router = useRouter()
  const form = useForm({ resolver: zodResolver(editUserSchema), defaultValues: { name: user.name, email: user.email, role: user.role } })
  const { errors, isSubmitting } = form.formState
  const update = useKitMutation((patch: Partial<StaffUser>) => adapter.update("users", user.id, patch), {
    success: (saved) => ({ title: `Data ${saved.name} diperbarui` }),
    invalidate: ["users"],
  })
  const submit = form.handleSubmit(async ({ role, ...identity }) => {
    try {
      await update.mutateAsync(isSelf ? identity : { ...identity, role })
      if (isSelf) {
        // The sidebar shows this name, and it comes from the server layout.
        router.refresh()
      }
      onDone()
    } catch (error) {
      showApiError(form, error)
    }
  })

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="pe-8 leading-snug break-words">Ubah {user.name}</DialogTitle>
        <DialogDescription>
          Dibuat {formatDay(user.createdAt)}. Terakhir masuk: {formatLastSeen(user.lastSignInAt)}.
        </DialogDescription>
      </DialogHeader>
      <FormAlert message={errors.root?.message} />
      <FieldGroup className="gap-4">
        <FormField label="Nama" error={errors.name?.message}>
          {(control) => <Input {...control} {...form.register("name")} className="h-9" autoComplete="off" maxLength={100} />}
        </FormField>
        <FormField label="Email" error={errors.email?.message} description="Dipakai untuk masuk.">
          {(control) => <Input {...control} {...form.register("email")} className="h-9" type="email" autoComplete="off" />}
        </FormField>
        <FormField
          label="Peran"
          error={errors.role?.message}
          description={isSelf ? "Anda tidak dapat mengubah peran sendiri. Minta admin lain melakukannya." : undefined}
        >
          {(control) =>
            isSelf ? (
              <NativeSelect {...control} disabled defaultValue={user.role} className={SELECT_CLASS}>
                {ROLE_OPTIONS}
              </NativeSelect>
            ) : (
              <NativeSelect {...control} {...form.register("role")} className={SELECT_CLASS}>
                {ROLE_OPTIONS}
              </NativeSelect>
            )
          }
        </FormField>
      </FieldGroup>
      <FormFooter saving={isSubmitting} submit="Simpan perubahan" />
    </form>
  )
}

function PasswordForm({ user, onDone }: { user: StaffUser; onDone: () => void }) {
  const form = useForm({ resolver: zodResolver(setPasswordSchema), defaultValues: { password: "" } })
  const { errors, isSubmitting } = form.formState
  const setPassword = useKitMutation((input: { password: string }) => request<void>(`/api/users/${encodeURIComponent(user.id)}/password`, "POST", input), {
    success: () => ({ title: `Kata sandi ${user.name} diganti`, description: "Semua perangkatnya sudah dikeluarkan." }),
    invalidate: ["users"],
  })
  const submit = form.handleSubmit(async (input) => {
    try {
      await setPassword.mutateAsync(input)
      onDone()
    } catch (error) {
      showApiError(form, error)
    }
  })

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Atur kata sandi baru</DialogTitle>
        <DialogDescription className="break-words">
          Untuk {user.name} ({user.email}). Orang ini langsung dikeluarkan dari semua perangkat dan harus masuk dengan kata sandi baru.
        </DialogDescription>
      </DialogHeader>
      <FormAlert message={errors.root?.message} />
      <FieldGroup>
        <FormField label="Kata sandi baru" error={errors.password?.message} description={PASSWORD_HELP}>
          {(control) => <PasswordInput {...control} {...form.register("password")} autoComplete="new-password" />}
        </FormField>
      </FieldGroup>
      <FormFooter saving={isSubmitting} submit="Atur kata sandi" />
    </form>
  )
}

function StatusConfirm({ user, onDone }: { user: StaffUser; onDone: () => void }) {
  const update = useKitMutation(() => adapter.update("users", user.id, { isActive: !user.isActive }), {
    success: (saved) => ({ title: `Akun ${saved.name} ${saved.isActive ? "diaktifkan kembali" : "dinonaktifkan"}` }),
    invalidate: ["users"],
  })
  const action = user.isActive ? "Nonaktifkan" : "Aktifkan kembali"

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle className="max-w-full break-words">
          {action} {user.name}?
        </AlertDialogTitle>
        <AlertDialogDescription>
          {user.isActive
            ? `${user.name} langsung dikeluarkan dari semua perangkat dan tidak dapat masuk sampai akunnya diaktifkan kembali. Datanya tetap tersimpan.`
            : `${user.name} dapat masuk lagi sebagai ${ROLE_LABELS[user.role]} dengan ${user.email} dan kata sandi terakhirnya.`}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <FormAlert message={update.error?.message} />
      <AlertDialogFooter>
        <AlertDialogCancel size="lg" disabled={update.isPending}>
          Batal
        </AlertDialogCancel>
        <AlertDialogAction
          size="lg"
          variant={user.isActive ? "destructive" : "default"}
          disabled={update.isPending}
          onClick={() => update.mutate(undefined, { onSuccess: onDone })}
        >
          {update.isPending && <Spinner data-icon="inline-start" aria-hidden />}
          {action}
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  )
}

/**
 * Every dialog of the user list. `dialog` stays set while `open` turns false,
 * so the text does not change during the closing animation.
 */
export function UserDialogs({
  dialog,
  open,
  onClose,
  currentUserId,
  returnFocus,
}: {
  dialog: UserDialog | null
  open: boolean
  onClose: () => void
  currentUserId: string
  /** The element to focus after closing. */
  returnFocus: () => HTMLElement | null
}) {
  // A dialog closed halfway through a save would hide the error, so it stays until the answer is in.
  const saving = useIsMutating() > 0
  const onOpenChange = (next: boolean) => {
    if (!next && !saving) {
      onClose()
    }
  }

  return (
    <>
      <Dialog open={open && dialog?.kind !== "status"} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md" finalFocus={returnFocus}>
          {dialog?.kind === "create" && <CreateForm onDone={onClose} />}
          {dialog?.kind === "edit" && <EditForm key={dialog.user.id} user={dialog.user} isSelf={dialog.user.id === currentUserId} onDone={onClose} />}
          {dialog?.kind === "password" && <PasswordForm key={dialog.user.id} user={dialog.user} onDone={onClose} />}
        </DialogContent>
      </Dialog>
      <AlertDialog open={open && dialog?.kind === "status"} onOpenChange={onOpenChange}>
        <AlertDialogContent finalFocus={returnFocus}>{dialog?.kind === "status" && <StatusConfirm key={dialog.user.id} user={dialog.user} onDone={onClose} />}</AlertDialogContent>
      </AlertDialog>
    </>
  )
}
