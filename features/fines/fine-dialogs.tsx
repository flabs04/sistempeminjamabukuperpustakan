"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useIsMutating, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import type { z } from "zod"

import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldGroup } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { FormAlert, FormField, showApiError } from "@/features/users/form-parts"
import { formatDate } from "@/kit/data/format"
import { dataKeys, useKitMutation, useRecord } from "@/kit/data/hooks"
import { ErrorState } from "@/kit/ui-patterns/query-state"
import type { Resources } from "@/lib/data"
import { formatRupiah } from "@/lib/format"
import { ApiError, request } from "@/lib/http-adapter"
import { correctionSchema, PAYMENT_METHODS, paymentSchema, waiveSchema, type Fine, type FineDetail } from "@/lib/schemas/fines"

import { FineStatus, METHOD_LABELS, reasonText } from "./fine-parts"

/** `key` is new for every opening, so each opened form gets its own payment id. */
export type FineDialog = { kind: "detail" | "pay" | "correct" | "waive"; fine: Fine; key: string }

type FormProps = { fine: Fine; onDone: () => void }

const METHOD_OPTIONS = PAYMENT_METHODS.map((method) => (
  <NativeSelectOption key={method} value={method}>
    {METHOD_LABELS[method]}
  </NativeSelectOption>
))

/** Whole rupiah from typed or pasted text: "Rp 10.000,00" is 10000, and nothing is 0. */
const parseRupiah = (text: string) => Number(text.split(",")[0].replace(/\D/g, "").slice(0, 9))

type InputProps = Omit<React.ComponentProps<typeof Input>, "value" | "onChange">

function RupiahInput({ value, onChange, ...props }: InputProps & { value: number; onChange: (value: number) => void }) {
  return <Input {...props} inputMode="numeric" autoComplete="off" className="h-9 font-mono" value={value || ""} onChange={(event) => onChange(parseRupiah(event.target.value))} />
}

function FormFooter({ saving, submit, destructive }: { saving: boolean; submit: string; destructive?: boolean }) {
  return (
    <DialogFooter>
      <DialogClose disabled={saving} render={<Button type="button" variant="outline" size="lg" />}>
        Batal
      </DialogClose>
      <Button type="submit" size="lg" variant={destructive ? "destructive" : "default"} disabled={saving}>
        {saving && <Spinner data-icon="inline-start" aria-hidden />}
        {submit}
      </Button>
    </DialogFooter>
  )
}

/** Sends one change to a fine. After a failure the list is read again too, because the change may still have arrived. */
function useFineAction<Input>(fine: Fine, path: "payments" | "corrections" | "waive", title: string) {
  const client = useQueryClient()
  const mutation = useKitMutation((input: Input) => request<FineDetail>(`/api/fines/${fine.id}/${path}`, "POST", input), {
    success: (saved) => ({
      title,
      description: saved.status === "unpaid" ? `Sisa denda ${saved.memberName}: ${formatRupiah(saved.outstanding)}.` : `Denda ${saved.memberName} selesai.`,
    }),
    invalidate: ["fines", "members"],
  })
  return async (input: Input) => {
    try {
      await mutation.mutateAsync(input)
    } catch (error) {
      void client.invalidateQueries({ queryKey: dataKeys.resource("fines") })
      if (error instanceof ApiError && error.status === 0 && path !== "waive") {
        throw new Error("Koneksi terputus, jadi belum pasti tercatat. Kirim lagi dari formulir ini; catatannya tidak akan dobel.")
      }
      throw error
    }
  }
}

/** Payment and correction are the same form: an amount, a method and a note. */
function EntryForm({ fine, kind, onDone }: FormProps & { kind: "pay" | "correct" }) {
  const paying = kind === "pay"
  const limit = paying ? fine.outstanding : fine.paid
  // Kept while this form is open, so sending it again after a lost answer cannot record it twice.
  const [paymentId] = useState(() => crypto.randomUUID())
  const [received, setReceived] = useState(0)
  const [schema] = useState(() => {
    const base = (paying ? paymentSchema : correctionSchema).omit({ paymentId: true })
    return base.extend({ amount: base.shape.amount.max(limit, `Maksimal ${formatRupiah(limit)}.`) })
  })
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { amount: paying ? fine.outstanding : 0, method: "cash", note: "" },
  })
  const { errors, isSubmitting } = form.formState
  const [amount, method] = useWatch({ control: form.control, name: ["amount", "method"] })
  const send = useFineAction<z.input<typeof paymentSchema>>(fine, paying ? "payments" : "corrections", paying ? "Pembayaran diterima" : "Koreksi dicatat")
  const submit = form.handleSubmit(async (input) => {
    try {
      await send({ ...input, paymentId })
      onDone()
    } catch (error) {
      showApiError(form, error)
    }
  })

  return (
    <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{paying ? "Terima pembayaran" : "Koreksi pembayaran"}</DialogTitle>
        <DialogDescription className="break-words">
          {fine.memberName}, “{fine.bookTitle}”.{" "}
          {paying
            ? `Sisa denda ${formatRupiah(fine.outstanding)} dari ${formatRupiah(fine.amount)}.`
            : `Tercatat dibayar ${formatRupiah(fine.paid)}. Pembayaran lama tidak diubah; koreksi menjadi catatan baru dan sisa dendanya bertambah.`}
        </DialogDescription>
      </DialogHeader>
      <FormAlert message={errors.root?.message} />
      <FieldGroup className="gap-4">
        <FormField
          label={paying ? "Jumlah dibayar (Rp)" : "Jumlah yang ditarik kembali (Rp)"}
          error={errors.amount?.message}
          description={`${formatRupiah(amount)}${paying && amount < limit ? `, sisa ${formatRupiah(limit - amount)}` : ""}`}
        >
          {(control) => <Controller control={form.control} name="amount" render={({ field }) => <RupiahInput {...control} {...field} autoFocus />} />}
        </FormField>
        <FormField label="Metode" error={errors.method?.message}>
          {(control) => (
            <NativeSelect {...control} {...form.register("method")} className="w-full [&_select]:h-9">
              {METHOD_OPTIONS}
            </NativeSelect>
          )}
        </FormField>
        {paying && method === "cash" && (
          <FormField
            label="Uang diterima (Rp, opsional)"
            description={
              <span aria-live="polite">
                {received === 0
                  ? "Isi untuk menghitung kembalian. Tidak disimpan."
                  : received < amount
                    ? `Kurang ${formatRupiah(amount - received)}`
                    : `Kembalian ${formatRupiah(received - amount)}`}
              </span>
            }
          >
            {(control) => <RupiahInput {...control} value={received} onChange={setReceived} />}
          </FormField>
        )}
        <FormField label={paying ? "Catatan (opsional)" : "Alasan"} error={errors.note?.message}>
          {(control) => <Input {...control} {...form.register("note")} className="h-9" autoComplete="off" maxLength={200} />}
        </FormField>
      </FieldGroup>
      <FormFooter saving={isSubmitting} submit={paying ? "Terima pembayaran" : "Catat koreksi"} />
    </form>
  )
}

function WaiveForm({ fine, onDone }: FormProps) {
  const form = useForm({ resolver: zodResolver(waiveSchema), defaultValues: { reason: "" } })
  const { errors, isSubmitting } = form.formState
  const send = useFineAction<z.input<typeof waiveSchema>>(fine, "waive", "Denda dibebaskan")
  const submit = form.handleSubmit(async (input) => {
    try {
      await send(input)
      onDone()
    } catch (error) {
      showApiError(form, error)
    }
  })

  return (
    <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="pe-8 leading-snug break-words">Bebaskan denda {fine.memberName}?</DialogTitle>
        <DialogDescription className="break-words">
          Sisa {formatRupiah(fine.outstanding)} untuk “{fine.bookTitle}” tidak akan ditagih lagi. Ini tidak dapat dibatalkan.
        </DialogDescription>
      </DialogHeader>
      <FormAlert message={errors.root?.message} />
      <FormField label="Alasan" error={errors.reason?.message}>
        {(control) => <Textarea {...control} {...form.register("reason")} autoFocus maxLength={200} />}
      </FormField>
      <FormFooter saving={isSubmitting} submit="Bebaskan denda" destructive />
    </form>
  )
}

function Detail({ fine: row, isAdmin, onOpen }: { fine: Fine; isAdmin: boolean; onOpen: (kind: FineDialog["kind"], fine: Fine) => void }) {
  const record = useRecord<Resources, "fines">("fines", row.id)
  // The single record carries its payments; the list row, shown until it arrives, does not.
  const detail = record.data as FineDetail | undefined
  const fine = detail ?? row
  const facts: [string, React.ReactNode][] = [
    ["Alasan", reasonText(fine)],
    ["Dibuat", formatDate(fine.createdAt, "datetime")],
    ["Jumlah denda", formatRupiah(fine.amount)],
    ["Sudah dibayar", formatRupiah(fine.paid)],
    ["Sisa", formatRupiah(fine.outstanding)],
    ...(fine.status === "waived" ? ([["Dibebaskan oleh", fine.waivedByName], ["Alasan dibebaskan", fine.waivedReason]] as [string, React.ReactNode][]) : []),
  ]

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="pe-8 leading-snug break-words">Denda {fine.memberName}</DialogTitle>
        <DialogDescription className="break-words">
          {fine.memberCode} · {fine.bookTitle} ({fine.barcode})
        </DialogDescription>
      </DialogHeader>
      <div>
        <FineStatus status={fine.status} />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-end font-medium break-words tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <section className="flex flex-col gap-2">
        <h3 className="font-medium">Riwayat pembayaran</h3>
        {record.isError ? (
          <ErrorState error={record.error} onRetry={() => record.refetch()} />
        ) : !detail ? (
          <Skeleton className="h-14" />
        ) : detail.payments.length === 0 ? (
          <p className="text-muted-foreground">Belum ada pembayaran.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-lg border">
            {detail.payments.map((payment) => (
              <li key={payment.id} className="flex items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-medium">
                    {payment.amount < 0 ? "Koreksi" : "Pembayaran"} · {METHOD_LABELS[payment.method]}
                  </p>
                  <p className="text-xs break-words text-muted-foreground">
                    {formatDate(payment.paidAt, "datetime")}, oleh {payment.receivedByName}
                  </p>
                  {payment.note && <p className="text-xs break-words text-muted-foreground">{payment.note}</p>}
                </div>
                <span className="shrink-0 font-mono tabular-nums">{formatRupiah(payment.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {/* The forms prefill from these figures, so they open only once the current ones are in. */}
      {detail && (fine.status === "unpaid" || (isAdmin && fine.status === "paid")) && (
        <DialogFooter className="flex-wrap">
          {isAdmin && fine.paid > 0 && (
            <Button size="lg" variant="outline" onClick={() => onOpen("correct", fine)}>
              Koreksi pembayaran
            </Button>
          )}
          {isAdmin && fine.status === "unpaid" && (
            <Button size="lg" variant="outline" onClick={() => onOpen("waive", fine)}>
              Bebaskan denda
            </Button>
          )}
          {fine.status === "unpaid" && (
            <Button size="lg" onClick={() => onOpen("pay", fine)}>
              Terima pembayaran
            </Button>
          )}
        </DialogFooter>
      )}
    </div>
  )
}

/** Every dialog of the fines list. `dialog` stays set while `open` turns false, so the text does not change during the closing animation. */
export function FineDialogs({
  dialog,
  open,
  onOpen,
  onClose,
  isAdmin,
  returnFocus,
}: {
  dialog: FineDialog | null
  open: boolean
  onOpen: (kind: FineDialog["kind"], fine: Fine) => void
  onClose: () => void
  isAdmin: boolean
  /** The element to focus after closing. */
  returnFocus: () => HTMLElement | null
}) {
  // A dialog closed halfway through a save would hide the error, so it stays until the answer is in.
  const saving = useIsMutating() > 0
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !saving && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md" finalFocus={returnFocus}>
        {dialog?.kind === "detail" && <Detail key={dialog.key} fine={dialog.fine} isAdmin={isAdmin} onOpen={onOpen} />}
        {(dialog?.kind === "pay" || dialog?.kind === "correct") && <EntryForm key={dialog.key} kind={dialog.kind} fine={dialog.fine} onDone={onClose} />}
        {dialog?.kind === "waive" && <WaiveForm key={dialog.key} fine={dialog.fine} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  )
}
