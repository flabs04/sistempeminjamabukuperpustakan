"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm, type UseFormReturn } from "react-hook-form"
import { z } from "zod"

import { FieldGroup } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { FormAlert, FormField, showApiError } from "@/features/users/form-parts"
import { bookSchema, type Book, type BookInput } from "@/lib/schemas/catalog"

import { LookupPicker } from "./lookup-picker"

export const LANGUAGES: Record<string, string> = { id: "Indonesia", en: "Inggris", ar: "Arab", jv: "Jawa", su: "Sunda", ja: "Jepang", zh: "Mandarin", ko: "Korea" }

/** What the inputs hold: text everywhere, authors one per line. */
const toValues = (book: Partial<Book>) => ({
  isbn13: book.isbn13 ?? "",
  title: book.title ?? "",
  subtitle: book.subtitle ?? "",
  authors: book.authors?.join("\n") ?? "",
  publisher: book.publisher ?? "",
  categoryId: book.categoryId ?? null,
  publishYear: book.publishYear?.toString() ?? "",
  edition: book.edition ?? "",
  language: book.language ?? "id",
  pageCount: book.pageCount?.toString() ?? "",
  callNumber: book.callNumber ?? "",
  synopsis: book.synopsis ?? "",
})
type Values = ReturnType<typeof toValues>

/** -1 fails the schema's minimum, which gives the message for that field. */
const whole = (text: string) => (text.trim() === "" ? null : /^\d{1,6}$/.test(text.trim()) ? Number(text) : -1)

const formSchema = z
  .custom<Values>()
  .transform((values): z.input<typeof bookSchema> => ({
    ...values,
    authors: values.authors.split("\n").filter((name) => name.trim() !== ""),
    publishYear: whole(values.publishYear),
    pageCount: whole(values.pageCount),
  }))
  .pipe(bookSchema)

/** The fields of a book. `footer` holds the buttons and learns whether a save is running. */
export function BookForm({ book, onSave, footer }: { book: Partial<Book>; onSave: (input: BookInput) => Promise<void>; footer: (saving: boolean) => React.ReactNode }) {
  const form = useForm<Values, unknown, BookInput>({ resolver: zodResolver(formSchema), defaultValues: toValues(book) })
  const { errors, isSubmitting } = form.formState
  const submit = form.handleSubmit(async (input) => {
    try {
      await onSave(input)
    } catch (error) {
      showApiError(form as unknown as UseFormReturn<Values>, error)
    }
  })
  const authorErrors = errors.authors as { message?: string } | { message?: string }[] | undefined
  const authorError = Array.isArray(authorErrors) ? authorErrors.find(Boolean)?.message : authorErrors?.message

  const text = (name: Exclude<keyof Values, "categoryId">, label: string, props?: React.ComponentProps<"input"> & { description?: string }) => {
    const { description, ...input } = props ?? {}
    return (
      <FormField label={label} error={errors[name]?.message} description={description}>
        {(control) => <Input autoComplete="off" {...input} {...control} {...form.register(name)} className="h-9" />}
      </FormField>
    )
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <FormAlert message={errors.root?.message} />
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">{text("title", "Judul", { maxLength: 300, autoFocus: true })}</div>
        <div className="sm:col-span-2">{text("subtitle", "Subjudul", { maxLength: 300 })}</div>
        <FormField label="Penulis" error={authorError} description="Satu nama per baris.">
          {(control) => <Textarea {...control} {...form.register("authors")} rows={3} />}
        </FormField>
        <div className="flex flex-col gap-4">
          {text("publisher", "Penerbit", { maxLength: 200 })}
          {text("isbn13", "ISBN", { inputMode: "numeric" })}
        </div>
        <FormField label="Kategori" error={errors.categoryId?.message}>
          {(control) => (
            <Controller
              control={form.control}
              name="categoryId"
              render={({ field }) => <LookupPicker {...control} resource="categories" canCreate value={field.value} onChange={field.onChange} placeholder="Pilih kategori" />}
            />
          )}
        </FormField>
        {text("callNumber", "Nomor panggil", { maxLength: 50, placeholder: "813 AND l" })}
        {text("publishYear", "Tahun terbit", { inputMode: "numeric", maxLength: 4 })}
        {text("edition", "Edisi", { maxLength: 100 })}
        <FormField label="Bahasa" error={errors.language?.message}>
          {(control) => (
            <NativeSelect {...control} {...form.register("language")} className="w-full [&_select]:h-9">
              {[...new Set([...Object.keys(LANGUAGES), book.language ?? "id"])].map((code) => (
                <NativeSelectOption key={code} value={code}>
                  {LANGUAGES[code] ?? code}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </FormField>
        {text("pageCount", "Jumlah halaman", { inputMode: "numeric", maxLength: 5 })}
        <div className="sm:col-span-2">
          <FormField label="Sinopsis" error={errors.synopsis?.message}>
            {(control) => <Textarea {...control} {...form.register("synopsis")} rows={4} maxLength={5000} />}
          </FormField>
        </div>
      </FieldGroup>
      {footer(isSubmitting)}
    </form>
  )
}
