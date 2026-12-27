"use client"

import { useQuery } from "@tanstack/react-query"
import { useWatch, type Control, type FieldPathByValue, type FieldValues } from "react-hook-form"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { dataKeys } from "@/kit/data/hooks"
import { SettingsSkeleton } from "@/kit/settings/section"
import { ErrorState } from "@/kit/ui-patterns/query-state"
import { formatRupiah } from "@/lib/format"
import { request } from "@/lib/http-adapter"
import type { LibrarySettings } from "@/lib/schemas/members"

/** Loads the settings, then renders the form with them. */
export function WithSettings({ children }: { children: (settings: LibrarySettings) => React.ReactNode }) {
  const settings = useQuery({ queryKey: dataKeys.resource("settings"), queryFn: () => request<LibrarySettings>("/api/settings") })
  if (settings.data) {
    return children(settings.data)
  }
  return settings.isError ? <ErrorState error={settings.error} onRetry={() => settings.refetch()} className="border bg-card" /> : <SettingsSkeleton />
}

export const saveSettings = (patch: Partial<LibrarySettings>) => request<LibrarySettings>("/api/settings", "PATCH", patch)

export function SaveButton({ saving }: { saving: boolean }) {
  return (
    <Button type="submit" size="lg" className="w-fit max-md:h-11" disabled={saving}>
      {saving && <Spinner data-icon="inline-start" aria-hidden />}
      Simpan
    </Button>
  )
}

/** Register options for whole numbers. People type "20.000", so dots and spaces are dropped; empty is null. */
export const wholeNumber = {
  setValueAs: (value: unknown) => {
    const text = String(value ?? "").replace(/[.\s]/g, "")
    return text === "" ? null : Number(text)
  },
}

/** For fields whose schema has no Indonesian message for "not a number". */
export const numberMessages = { error: () => "Isi angka bulat." }

/** The typed amount read back as rupiah, so a missing zero is noticed. */
export function RupiahPreview<T extends FieldValues>({ control, name, empty }: { control: Control<T>; name: FieldPathByValue<T, number | null>; empty: string }) {
  const amount: unknown = useWatch({ control, name })
  return typeof amount === "number" && Number.isInteger(amount) ? formatRupiah(amount) : empty
}
