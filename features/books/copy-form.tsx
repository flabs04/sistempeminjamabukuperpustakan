"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm, type UseFormReturn } from "react-hook-form"
import { z } from "zod"

import { FieldGroup } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { FormAlert, FormField, showApiError } from "@/features/users/form-parts"
import { useKitMutation } from "@/kit/data/hooks"
import { request } from "@/lib/http-adapter"
import { COPY_CONDITIONS, createCopiesSchema, updateCopySchema, type Copy } from "@/lib/schemas/catalog"

import { CONDITION_LABELS, COPY_STATUS } from "./book-parts"
import { LookupPicker } from "./lookup-picker"

const EDITABLE = updateCopySchema.shape.status.unwrap().options
const isEditable = (status: Copy["status"]): status is (typeof EDITABLE)[number] => (EDITABLE as readonly string[]).includes(status)

const toValues = (copy?: Copy) => ({
  count: "1",
  shelfId: copy?.shelfId ?? null,
  condition: copy?.condition ?? "good",
  status: copy?.status ?? "available",
  price: copy?.price?.toString() ?? "",
  acquiredOn: copy?.acquiredOn ?? "",
  notes: copy?.notes ?? "",
})
type Values = ReturnType<typeof toValues>

/** "85.000" and "Rp 85.000,00" both mean 85000. */
const toRupiah = (text: string) => {
  const digits = text.replace(/,.*$/, "").replace(/\D/g, "")
  return digits ? Number(digits) : null
}
const shared = ({ shelfId, condition, price, acquiredOn, notes }: Values) => ({ shelfId, condition, price: toRupiah(price), acquiredOn: acquiredOn || null, notes })

const createForm = z
  .custom<Values>()
  .transform((values): z.input<typeof createCopiesSchema> => ({ ...shared(values), count: /^\d{1,4}$/.test(values.count) ? Number(values.count) : 0 }))
  .pipe(createCopiesSchema)
const editForm = z
  .custom<Values>()
  // Circulation owns the status of a borrowed or held copy, so the form leaves it out.
  .transform((values): z.input<typeof updateCopySchema> => ({ ...shared(values), status: isEditable(values.status) ? values.status : undefined }))
  .pipe(updateCopySchema)

/** Adds copies to a book, or edits one `copy`. Resolves with the saved copies. */
export function CopyForm({ bookId, copy, onDone, footer }: { bookId: string; copy?: Copy; onDone: (copies: Copy[]) => void; footer: (saving: boolean) => React.ReactNode }) {
  const form = useForm<Values, unknown, object>({ resolver: zodResolver<Values, unknown, object>(copy ? editForm : createForm), defaultValues: toValues(copy) })
  const { errors, isSubmitting } = form.formState
  const save = useKitMutation(
    async (input: object) => (copy ? [await request<Copy>(`/api/copies/${copy.id}`, "PATCH", input)] : request<Copy[]>(`/api/books/${bookId}/copies`, "POST", input)),
    { success: (saved) => ({ title: copy ? `${copy.barcode} diperbarui` : `${saved.length} eksemplar ditambahkan` }) }
  )
  const submit = form.handleSubmit(async (input) => {
    try {
      onDone(await save.mutateAsync(input))
    } catch (error) {
      showApiError(form as unknown as UseFormReturn<Values>, error)
    }
  })

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <FormAlert message={errors.root?.message} />
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        {copy ? (
          <FormField
            label="Status"
            error={errors.status?.message}
            description={isEditable(copy.status) ? undefined : "Berubah lewat pengembalian atau reservasi, bukan di sini."}
          >
            {(control) => (
              <NativeSelect {...control} {...form.register("status")} disabled={!isEditable(copy.status)} className="w-full [&_select]:h-9">
                {(isEditable(copy.status) ? EDITABLE : [copy.status]).map((status) => (
                  <NativeSelectOption key={status} value={status}>
                    {COPY_STATUS[status].label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </FormField>
        ) : (
          <FormField label="Jumlah eksemplar" error={errors.count?.message} description="Barcode dibuat otomatis.">
            {(control) => <Input {...control} {...form.register("count")} className="h-9" inputMode="numeric" maxLength={3} autoComplete="off" autoFocus />}
          </FormField>
        )}
        <FormField label="Kondisi" error={errors.condition?.message}>
          {(control) => (
            <NativeSelect {...control} {...form.register("condition")} className="w-full [&_select]:h-9">
              {COPY_CONDITIONS.map((condition) => (
                <NativeSelectOption key={condition} value={condition}>
                  {CONDITION_LABELS[condition]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <FormField label="Rak" error={errors.shelfId?.message}>
          {(control) => (
            <Controller
              control={form.control}
              name="shelfId"
              render={({ field }) => <LookupPicker {...control} resource="shelves" canCreate value={field.value} onChange={field.onChange} placeholder="Pilih rak" />}
            />
          )}
        </FormField>
        <FormField label="Harga (Rp)" error={errors.price?.message} description="Biaya awal bila hilang.">
          {(control) => <Input {...control} {...form.register("price")} className="h-9" inputMode="numeric" placeholder="85.000" autoComplete="off" />}
        </FormField>
        <FormField label="Tanggal diterima" error={errors.acquiredOn?.message}>
          {(control) => <Input {...control} {...form.register("acquiredOn")} className="h-9" type="date" />}
        </FormField>
        <div className="sm:col-span-2">
          <FormField label="Catatan" error={errors.notes?.message}>
            {(control) => <Textarea {...control} {...form.register("notes")} rows={2} maxLength={500} />}
          </FormField>
        </div>
      </FieldGroup>
      {footer(isSubmitting)}
    </form>
  )
}
