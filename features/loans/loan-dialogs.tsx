"use client"

import { useIsMutating } from "@tanstack/react-query"
import { useState } from "react"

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
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { FormAlert, FormField } from "@/features/users/form-parts"
import { formatDay } from "@/features/users/user-parts"
import { useKitMutation } from "@/kit/data/hooks"
import { formatRupiah } from "@/lib/format"
import { request } from "@/lib/http-adapter"
import type { Loan } from "@/lib/schemas/loans"

import { readRupiah } from "./loan-parts"

export type LoanDialog = { kind: "renew" | "lost"; loan: Loan }

type Props = { loan: Loan; onDone: () => void }

function Footer({ action, saving, destructive, onConfirm }: { action: string; saving: boolean; destructive?: boolean; onConfirm: () => void }) {
  return (
    <AlertDialogFooter>
      <AlertDialogCancel size="lg" disabled={saving}>
        Batal
      </AlertDialogCancel>
      <AlertDialogAction size="lg" variant={destructive ? "destructive" : "default"} disabled={saving} onClick={onConfirm}>
        {saving && <Spinner data-icon="inline-start" aria-hidden />}
        {action}
      </AlertDialogAction>
    </AlertDialogFooter>
  )
}

function RenewConfirm({ loan, onDone }: Props) {
  const renew = useKitMutation(() => request<Loan>(`/api/loans/${loan.id}/renew`, "POST", { dueOn: loan.dueOn }), {
    success: (saved) => ({ title: `"${saved.bookTitle}" diperpanjang`, description: `Jatuh tempo baru: ${formatDay(saved.dueOn)}.` }),
    invalidate: ["loans"],
  })
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle className="max-w-full break-words">Perpanjang &quot;{loan.bookTitle}&quot;?</AlertDialogTitle>
        <AlertDialogDescription>
          Dipinjam {loan.memberName}, jatuh tempo {formatDay(loan.dueOn)}, sudah diperpanjang {loan.renewalCount} kali. Jatuh tempo baru dihitung dari tanggal itu.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <FormAlert message={renew.error?.message} />
      <Footer action="Perpanjang" saving={renew.isPending} onConfirm={() => renew.mutate(undefined, { onSuccess: onDone })} />
    </>
  )
}

function LostConfirm({ loan, onDone }: Props) {
  const [text, setText] = useState(loan.copyPrice === null ? "" : String(loan.copyPrice))
  const [error, setError] = useState<string>()
  const markLost = useKitMutation((fee: number) => request<Loan>(`/api/loans/${loan.id}/mark-lost`, "POST", { fee }), {
    success: (saved) => ({ title: `"${saved.bookTitle}" ditandai hilang`, description: `Tagihan ${saved.memberName} ada di halaman Denda.` }),
  })
  const fee = readRupiah(text)
  const submit = () => {
    if (fee === null) {
      setError("Isi biaya dalam angka bulat, misalnya 85000, atau 0 bila tidak ditagih.")
    } else {
      markLost.mutate(fee, { onSuccess: onDone })
    }
  }
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle className="max-w-full break-words">Tandai &quot;{loan.bookTitle}&quot; sebagai hilang?</AlertDialogTitle>
        <AlertDialogDescription>
          {fee === null ? "Biaya penggantian" : formatRupiah(fee)} akan ditagihkan kepada {loan.memberName}
          {loan.lateFine > 0 && `, ditambah denda telat ${formatRupiah(loan.lateFine)}`}. Ini tidak dapat dibatalkan.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <FormAlert message={markLost.error?.message} />
      <FormField label="Biaya penggantian (Rp)" error={error} description={loan.copyPrice === null ? "Harga eksemplar ini belum dicatat." : "Awalnya mengikuti harga eksemplar."}>
        {(control) => (
          <Input
            {...control}
            inputMode="numeric"
            autoComplete="off"
            className="h-11 font-mono"
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setError(undefined)
            }}
          />
        )}
      </FormField>
      <Footer action="Tandai hilang" destructive saving={markLost.isPending} onConfirm={submit} />
    </>
  )
}

/** `dialog` stays set while `open` turns false, so the text does not change during the closing animation. */
export function LoanDialogs({ dialog, open, onClose, returnFocus }: { dialog: LoanDialog | null; open: boolean; onClose: () => void; returnFocus: () => HTMLElement | null }) {
  // A dialog closed halfway through a save would hide the error, so it stays until the answer is in.
  const saving = useIsMutating() > 0
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && !saving && onClose()}>
      <AlertDialogContent finalFocus={returnFocus}>
        {dialog?.kind === "renew" && <RenewConfirm key={dialog.loan.id} loan={dialog.loan} onDone={onClose} />}
        {dialog?.kind === "lost" && <LostConfirm key={dialog.loan.id} loan={dialog.loan} onDone={onClose} />}
      </AlertDialogContent>
    </AlertDialog>
  )
}
