"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { LibraryIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"

import { FieldGroup } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { FormAlert, FormField, showApiError } from "@/features/users/form-parts"
import { useKitMutation } from "@/kit/data/hooks"
import { SettingsCard } from "@/kit/settings/section"
import { librarySettingsSchema, type LibrarySettings } from "@/lib/schemas/members"

import { SaveButton, saveSettings, WithSettings } from "./settings-form"

const identitySchema = librarySettingsSchema.pick({ name: true, address: true, phone: true })

function IdentityForm({ settings: { name, address, phone } }: { settings: LibrarySettings }) {
  const router = useRouter()
  const form = useForm({ resolver: zodResolver(identitySchema), defaultValues: { name, address, phone } })
  const { errors, isSubmitting } = form.formState
  const save = useKitMutation(saveSettings, { success: () => ({ title: "Data perpustakaan diperbarui" }), invalidate: ["settings"] })
  const submit = form.handleSubmit(async (input) => {
    try {
      await save.mutateAsync(input)
      // The sidebar shows the name, and it comes from the server layout.
      router.refresh()
    } catch (error) {
      showApiError(form, error)
    }
  })

  return (
    <form noValidate onSubmit={submit} className="flex max-w-md flex-col gap-4">
      <FormAlert message={errors.root?.message} />
      <FieldGroup className="gap-4">
        <FormField label="Nama perpustakaan" error={errors.name?.message}>
          {(control) => <Input {...control} {...form.register("name")} className="h-9" autoComplete="off" maxLength={100} />}
        </FormField>
        <FormField label="Alamat (opsional)" error={errors.address?.message}>
          {(control) => <Textarea {...control} {...form.register("address")} rows={3} />}
        </FormField>
        <FormField label="Telepon (opsional)" error={errors.phone?.message}>
          {(control) => <Input {...control} {...form.register("phone")} className="h-9" type="tel" autoComplete="off" />}
        </FormField>
      </FieldGroup>
      <SaveButton saving={isSubmitting} />
    </form>
  )
}

export function LibraryPage() {
  return (
    <WithSettings>
      {(settings) => (
        <SettingsCard icon={LibraryIcon} title="Data perpustakaan" description="Nama ini tampil di menu samping dan halaman depan.">
          <IdentityForm settings={settings} />
        </SettingsCard>
      )}
    </WithSettings>
  )
}
