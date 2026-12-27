"use client"

import { useQueryClient } from "@tanstack/react-query"
import { CircleCheckIcon, OctagonXIcon, Volume2Icon, VolumeXIcon } from "lucide-react"
import { useEffect, useRef } from "react"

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
import { Kbd } from "@/components/ui/kbd"
import { Spinner } from "@/components/ui/spinner"
import { ScanField, type ScanFieldHandle } from "@/features/scan/scan-field"
import { PageHeader } from "@/kit/ui-patterns/page-header"
import { Segmented } from "@/kit/ui-patterns/segmented"
import { cn } from "@/lib/utils"

import { CheckoutPanel } from "./checkout-panel"
import { useDesk, type Mode } from "./desk"
import { ReturnPanel } from "./return-panel"

const MODES: { value: Mode; label: string }[] = [
  { value: "checkout", label: "Pinjam" },
  { value: "return", label: "Kembali" },
]

/** The outcome of the last scan: shown, and read out. */
function Notice() {
  const notice = useDesk((state) => state.notice)
  const busy = useDesk((state) => state.busy)
  const Icon = notice?.ok ? CircleCheckIcon : OctagonXIcon
  return (
    <div className="flex min-h-6 items-start gap-2 text-sm">
      {/* Both regions stay mounted: screen readers only announce changes inside one they already know. */}
      <div role="status" className="contents">
        {notice?.ok && <Message key={notice.n} icon={Icon} text={notice.text} className="text-success" />}
      </div>
      <div role="alert" className="contents">
        {notice && !notice.ok && <Message key={notice.n} icon={Icon} text={notice.text} className="text-destructive" />}
      </div>
      {busy > 0 && (
        <span className="ms-auto flex shrink-0 items-center gap-1.5 text-muted-foreground">
          <Spinner aria-hidden />
          Memproses{busy > 1 && ` ${busy}`}
        </span>
      )}
    </div>
  )
}

function Message({ icon: Icon, text, className }: { icon: React.ComponentType<{ className?: string }>; text: string; className: string }) {
  return (
    <p className={cn("flex min-w-0 items-start gap-2 font-medium", className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{text}</span>
    </p>
  )
}

function SwitchMember({ onClosed }: { onClosed: () => void }) {
  const { member, switchTo, asking, copies, answerSwitch } = useDesk()
  return (
    <AlertDialog open={asking} onOpenChange={(open) => !open && answerSwitch(false)}>
      <AlertDialogContent
        finalFocus={() => {
          onClosed()
          return false
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="max-w-full break-words">Ganti anggota ke {switchTo?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            {copies.length} buku di daftar disiapkan untuk {member?.name}. Bila diganti, buku itu akan dipinjamkan kepada {switchTo?.name}.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg">Tetap {member?.name}</AlertDialogCancel>
          <AlertDialogAction size="lg" onClick={() => answerSwitch(true)}>
            Ganti anggota
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** SIR-1 to SIR-4 and SCN-1 to SCN-3. `memberCode` comes from a link and is picked at once. */
export function CirculationPage({ memberCode }: { memberCode?: string }) {
  const client = useQueryClient()
  const field = useRef<ScanFieldHandle>(null)
  const { mode, muted, setMode, toggleMuted, scan } = useDesk()

  // A focused field opens the keyboard on a phone, so only desks with a mouse get it back by themselves.
  const focusScan = () => {
    if (window.matchMedia("(pointer: fine)").matches) {
      setTimeout(() => field.current?.focus())
    }
  }

  useEffect(() => useDesk.getState().open(memberCode), [memberCode])
  useEffect(
    () =>
      useDesk.subscribe((state, before) => {
        if (state.saved !== before.saved) void client.invalidateQueries()
      }),
    [client]
  )
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || (event.target instanceof Element && event.target.closest("[role=dialog], [role=alertdialog]"))) {
        return
      }
      const desk = useDesk.getState()
      if (event.key === "F2") desk.setMode(desk.mode === "checkout" ? "return" : "checkout")
      else if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && desk.mode === "checkout") desk.lend()
      else if (event.key === "Escape") desk.cancel()
      else return
      event.preventDefault()
      field.current?.focus()
    }
    const onFocus = () => document.activeElement === document.body && focusScan()
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("focus", onFocus)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("focus", onFocus)
    }
  }, [])

  return (
    <>
    {/* After any click the next scan must land in the field again, unless the click was for typing or to select text. */}
    <div
      className="flex min-w-0 flex-1 flex-col gap-4"
      onClick={(event) => {
        if (!(event.target as Element).closest("input, a, [data-keep-focus]") && window.getSelection()?.isCollapsed !== false) focusScan()
      }}
    >
      <PageHeader
        title="Pinjam & Kembali"
        description={mode === "checkout" ? "Scan kartu anggota dan buku, urutannya bebas." : "Scan buku yang kembali. Setiap scan langsung diproses."}
        actions={
          <>
            <Button variant="ghost" size="icon" className="size-11" aria-label="Bunyi scan" aria-pressed={!muted} onClick={toggleMuted}>
              {muted ? <VolumeXIcon /> : <Volume2Icon />}
            </Button>
            <Segmented aria-label="Mode" value={mode} onChange={setMode} options={MODES} size="default" className="w-52 max-md:[&_button]:h-10" />
            <Kbd className="max-md:hidden">F2</Kbd>
          </>
        }
      />
      <ScanField
        ref={field}
        autoFocus
        onScan={scan}
        label={mode === "checkout" ? "Scan kartu anggota atau buku" : "Scan buku yang dikembalikan"}
        placeholder={mode === "checkout" ? "Scan kartu anggota atau buku…" : "Scan buku yang kembali…"}
      />
      <Notice />
      {mode === "checkout" ? <CheckoutPanel /> : <ReturnPanel focusScan={focusScan} />}
    </div>
    <SwitchMember onClosed={focusScan} />
    </>
  )
}
