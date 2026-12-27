import { BookIcon, PrinterIcon } from "lucide-react"
import Link from "next/link"

import { Button, buttonVariants } from "@/components/ui/button"
import { DialogClose, DialogFooter } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { StatusBadge, type Tone } from "@/kit/ui-patterns/status-badge"
import type { Copy, CopyCondition, CopyStatus } from "@/lib/schemas/catalog"
import { cn } from "@/lib/utils"

export const COPY_STATUS: Record<CopyStatus, { label: string; tone: Tone }> = {
  available: { label: "Tersedia", tone: "success" },
  on_loan: { label: "Dipinjam", tone: "info" },
  on_hold: { label: "Ditahan", tone: "warning" },
  maintenance: { label: "Perbaikan", tone: "neutral" },
  lost: { label: "Hilang", tone: "danger" },
  withdrawn: { label: "Ditarik", tone: "muted" },
}

export const CONDITION_LABELS: Record<CopyCondition, string> = { good: "Baik", fair: "Cukup", damaged: "Rusak" }

export function CopyStatusBadge({ status }: { status: CopyStatus }) {
  return <StatusBadge tone={COPY_STATUS[status].tone}>{COPY_STATUS[status].label}</StatusBadge>
}

/** Decorative: the title always stands next to it. */
export function BookCover({ url, className }: { url: string | null; className?: string }) {
  return (
    <span className={cn("flex aspect-[2/3] shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground", className)}>
      {url ? (
        // The image optimizer cannot send the session cookie this address needs.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        <BookIcon className="size-1/3" aria-hidden />
      )}
    </span>
  )
}

export function FormFooter({ saving, submit }: { saving: boolean; submit: string }) {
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

/** Shown right after adding copies, because a copy cannot be lent before its label is on it. */
export function CopiesAdded({ copies }: { copies: Copy[] }) {
  const [first, last] = [copies[0].barcode, copies[copies.length - 1].barcode]
  return (
    <div role="status" className="flex flex-col items-start gap-3 rounded-xl border bg-card p-4">
      <p>
        <span className="font-medium">{copies.length} eksemplar ditambahkan:</span> <span className="font-mono">{first === last ? first : `${first} – ${last}`}</span>
      </p>
      <Link href={`/dashboard/labels?copies=${copies.map((copy) => copy.id).join(",")}`} className={buttonVariants({ size: "lg", className: "max-md:h-11" })}>
        <PrinterIcon data-icon="inline-start" />
        Cetak {copies.length} label
      </Link>
    </div>
  )
}
