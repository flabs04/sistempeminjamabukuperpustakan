"use client"

import { BookOpenIcon, CircleCheckIcon, IdCardIcon, XIcon } from "lucide-react"
import Link from "next/link"
import { useId } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Kbd } from "@/components/ui/kbd"
import { Spinner } from "@/components/ui/spinner"
import { formatDay } from "@/features/users/user-parts"
import { EmptyState } from "@/kit/ui-patterns/query-state"
import { StatusBadge } from "@/kit/ui-patterns/status-badge"
import { formatRupiah } from "@/lib/format"
import { cn } from "@/lib/utils"

import { basketProblems, useDesk } from "./desk"

function MemberCard({ problems, problemsId }: { problems: string[]; problemsId: string }) {
  const member = useDesk((state) => state.member)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Anggota</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {member ? (
          <>
            <div className="min-w-0">
              <p className="text-lg font-semibold break-words">{member.name}</p>
              <p className="text-muted-foreground">
                <span className="font-mono">{member.code}</span> · {[member.memberTypeName, member.classOrUnit].filter(Boolean).join(" · ")}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-muted-foreground">Pinjaman aktif</dt>
                <dd className="font-medium tabular-nums">
                  <Link href={`/dashboard/loans?member=${member.id}`} className="underline-offset-4 hover:underline">
                    {member.activeLoans} dari {member.loanLimit}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Denda</dt>
                <dd className={cn("font-medium tabular-nums", member.unpaidFines > 0 && "text-destructive")}>
                  {member.unpaidFines > 0 ? (
                    <Link href={`/dashboard/fines?member=${member.id}`} className="underline underline-offset-4">
                      {formatRupiah(member.unpaidFines)}
                    </Link>
                  ) : (
                    formatRupiah(0)
                  )}
                </dd>
              </div>
            </dl>
            <div id={problemsId} className="flex flex-col items-start gap-2">
              {problems.length === 0 ? (
                <StatusBadge tone="success">Boleh meminjam</StatusBadge>
              ) : (
                <>
                  <StatusBadge tone="danger">Belum bisa dipinjamkan</StatusBadge>
                  <ul className="flex list-disc flex-col gap-1 ps-4 text-destructive">
                    {problems.map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </>
        ) : (
          <EmptyState icon={IdCardIcon} className="p-4" title="Belum ada anggota" description="Scan kartu anggota yang berawalan AG." />
        )}
      </CardContent>
    </Card>
  )
}

function BasketCard() {
  const { copies, removeCopy } = useDesk()
  return (
    <Card>
      <CardHeader>
        <CardTitle>Buku ({copies.length})</CardTitle>
      </CardHeader>
      <CardContent>
        {copies.length === 0 ? (
          <EmptyState icon={BookOpenIcon} className="p-4" title="Belum ada buku" description="Scan label buku yang berawalan BK." />
        ) : (
          <ul className="flex flex-col divide-y">
            {copies.map((copy) => (
              <li key={copy.id} className="flex items-center gap-3 py-1.5">
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-words">{copy.bookTitle}</p>
                  <p className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
                    {copy.barcode}
                    {copy.status === "on_hold" && <StatusBadge tone="warning">Ditahan untuk pemesan</StatusBadge>}
                  </p>
                </div>
                <Button variant="ghost" size="icon" className="size-11" aria-label={`Keluarkan ${copy.barcode} ${copy.bookTitle}`} onClick={() => removeCopy(copy.id)}>
                  <XIcon />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function DoneCard() {
  const loans = useDesk((state) => state.done)!
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-success">
          <CircleCheckIcon className="size-5" aria-hidden />
          Dipinjam {loans[0].memberName}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p>
          Kembali paling lambat <strong>{formatDay(loans[0].dueOn)}</strong>
        </p>
        <ul className="flex flex-col gap-1">
          {loans.map((loan) => (
            <li key={loan.id} className="break-words">
              <span className="font-mono text-xs text-muted-foreground">{loan.barcode}</span> {loan.bookTitle}
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground">Scan kartu atau buku berikutnya untuk memulai peminjaman baru.</p>
      </CardContent>
    </Card>
  )
}

export function CheckoutPanel() {
  const { member, copies, lending, done, lend, cancel } = useDesk()
  const problemsId = useId()
  const problems = basketProblems(member, copies)

  if (done) {
    return <DoneCard />
  }
  return (
    <>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <MemberCard problems={problems} problemsId={problemsId} />
        <BasketCard />
      </div>
      <div className="sticky bottom-0 z-10 -mx-4 mt-auto -mb-4 flex flex-wrap items-center gap-3 border-t bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:mx-0 md:mb-0 md:rounded-xl md:border">
        <p className="min-w-0 flex-1 basis-full text-sm sm:basis-0">
          {problems.length > 0 ? (
            <span className="text-destructive">{problems[0]}</span>
          ) : member ? (
            <>
              Jatuh tempo: <strong>{formatDay(member.dueOn)}</strong>
            </>
          ) : (
            <span className="text-muted-foreground">Scan kartu anggota untuk melihat jatuh tempo.</span>
          )}
        </p>
        <Button variant="outline" className="h-11 px-4" disabled={lending || (!member && copies.length === 0)} onClick={cancel}>
          Batal
          <Kbd className="max-md:hidden">Esc</Kbd>
        </Button>
        <Button
          className="h-11 px-4 max-sm:flex-1"
          disabled={!member || copies.length === 0 || problems.length > 0 || lending}
          aria-describedby={member ? problemsId : undefined}
          onClick={lend}
        >
          {lending && <Spinner data-icon="inline-start" aria-hidden />}
          Pinjamkan {copies.length > 0 && `${copies.length} `}buku
          <Kbd className="max-md:hidden">Ctrl ⏎</Kbd>
        </Button>
      </div>
    </>
  )
}
