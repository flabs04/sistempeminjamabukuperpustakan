"use client"

import { RotateCcwIcon, Undo2Icon } from "lucide-react"
import Link from "next/link"
import { useId } from "react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { EmptyState } from "@/kit/ui-patterns/query-state"
import { StatusBadge } from "@/kit/ui-patterns/status-badge"
import { formatRupiah } from "@/lib/format"
import { FormField } from "@/features/users/form-parts"

import { useDesk, type ReturnEntry } from "./desk"

/** SIR-4. A return cannot be taken back, so damage is set before the scan that sends it. */
function DamageSwitch({ focusScan }: { focusScan: () => void }) {
  const { damage, setDamage, scan } = useDesk()
  const id = useId()
  return (
    <Card size="sm" className="px-3" data-keep-focus>
      <div className="flex min-h-8 items-center gap-3">
        <Switch
          id={id}
          checked={damage.on}
          onCheckedChange={(on) => {
            setDamage({ on, fee: "" })
            // A scanner ends with Enter, which would press a switch that kept the focus.
            if (!on) focusScan()
          }}
        />
        <label htmlFor={id} className="flex-1 py-2 font-medium">
          Tandai buku berikutnya rusak
          <span className="block font-normal text-muted-foreground">Nyalakan sebelum buku di-scan. Buku masuk perbaikan.</span>
        </label>
      </div>
      {damage.on && (
        <FormField label="Biaya kerusakan (Rp)" description="Isi 0 bila gratis, tekan Enter, lalu scan bukunya.">
          {(control) => (
            <Input
              {...control}
              autoFocus
              inputMode="numeric"
              autoComplete="off"
              className="h-11 font-mono"
              value={damage.fee}
              onChange={(event) => setDamage({ on: true, fee: event.target.value })}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.ctrlKey || event.metaKey) return
                event.preventDefault()
                // A book scanned while this field has the focus is still a scan, never part of the fee.
                const scanned = /^(.*?)((?:BK|AG)\d{6,})$/i.exec(event.currentTarget.value.trim())
                if (scanned) {
                  setDamage({ on: true, fee: scanned[1] })
                  scan(scanned[2])
                }
                focusScan()
              }}
            />
          )}
        </FormField>
      )}
    </Card>
  )
}

function Outcome({ entry }: { entry: ReturnEntry }) {
  const retryReturn = useDesk((state) => state.retryReturn)
  if (entry.state === "running") {
    return (
      <p className="flex items-center gap-2 text-muted-foreground">
        <Spinner aria-hidden />
        <span className="font-mono">{entry.input.barcode}</span> diproses
      </p>
    )
  }
  if (!entry.result) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <StatusBadge tone="danger">Gagal</StatusBadge> <span className="font-mono">{entry.input.barcode}</span>
          <p className="mt-1 break-words text-destructive">{entry.message}</p>
          {entry.input.condition === "damaged" && <p className="text-muted-foreground">Rusak, biaya {formatRupiah(entry.input.damageFee ?? 0)}</p>}
        </div>
        {entry.canRetry && (
          <Button variant="outline" className="h-11" onClick={() => retryReturn(entry)}>
            <RotateCcwIcon data-icon="inline-start" />
            Coba lagi
          </Button>
        )}
      </div>
    )
  }
  const { loan, fines, copyStatus } = entry.result
  const total = fines.reduce((sum, fine) => sum + fine.amount, 0)
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-medium break-words">{loan.bookTitle}</p>
        <p className="break-words text-muted-foreground">
          <span className="font-mono text-xs">{loan.barcode}</span> · {loan.memberName}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <StatusBadge tone="success">Dikembalikan</StatusBadge>
          {loan.lateDays > 0 && <StatusBadge tone="danger">Telat {loan.lateDays} hari</StatusBadge>}
          {copyStatus === "maintenance" && <StatusBadge tone="neutral">Rusak, masuk perbaikan</StatusBadge>}
          {copyStatus === "on_hold" && <StatusBadge tone="warning">Simpan: ditahan untuk pemesan</StatusBadge>}
        </div>
      </div>
      {total > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <p className="font-mono text-2xl font-semibold text-destructive tabular-nums">{formatRupiah(total)}</p>
            {fines.length > 1 && <p className="text-xs text-muted-foreground">{fines.map((fine) => `${fine.reason === "late" ? "Telat" : "Rusak"} ${formatRupiah(fine.amount)}`).join(" + ")}</p>}
          </div>
          <Button variant="outline" className="h-11" nativeButton={false} render={<Link href={`/dashboard/fines?member=${loan.memberId}`} />}>
            Bayar denda
          </Button>
        </div>
      )}
    </div>
  )
}

export function ReturnPanel({ focusScan }: { focusScan: () => void }) {
  const returns = useDesk((state) => state.returns)
  return (
    <>
      <DamageSwitch focusScan={focusScan} />
      {returns.length === 0 ? (
        <EmptyState icon={Undo2Icon} className="border bg-card" title="Belum ada buku kembali" description="Scan label buku. Hasil dan dendanya tampil di sini, yang terbaru di atas." />
      ) : (
        <ul aria-label="Buku yang baru diproses" className="flex flex-col gap-3">
          {returns.map((entry) => (
            <li key={entry.id} className="rounded-xl border bg-card p-4 text-sm">
              <Outcome entry={entry} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
