import { create } from "zustand"

import { formatDay } from "@/features/users/user-parts"
import { readRupiah } from "@/features/loans/loan-parts"
import { isScanMuted, scanFeedback, setScanMuted } from "@/features/scan/feedback"
import { parseCode } from "@/lib/barcode"
import { formatRupiah } from "@/lib/format"
import { ApiError, request } from "@/lib/http-adapter"
import type { Copy } from "@/lib/schemas/catalog"
import type { CheckoutInput, Loan, ReturnInput, ReturnResult, ScannedMember, ScanResult } from "@/lib/schemas/loans"

export type Mode = "checkout" | "return"

/** One scanned return, kept on screen with its outcome. */
export interface ReturnEntry {
  id: string
  input: ReturnInput
  state: "running" | "done" | "failed"
  result?: ReturnResult
  message?: string
  /** The server may not have received it, so sending it again makes sense. */
  canRetry?: boolean
}

interface Desk {
  mode: Mode
  member: ScannedMember | null
  copies: Copy[]
  /** Another member was scanned while the basket was filled; the queue waits while `asking`. */
  switchTo: ScannedMember | null
  asking: boolean
  lending: boolean
  /** The loans just made, until the next scan. */
  done: Loan[] | null
  /** For the next scanned book only. `fee` is what was typed. */
  damage: { on: boolean; fee: string }
  returns: ReturnEntry[]
  /** Scans and actions still waiting or running. */
  busy: number
  /** `n` makes a repeated message count as new for screen readers. */
  notice: { ok: boolean; text: string; n: number } | null
  /** Goes up after every change on the server. */
  saved: number
  muted: boolean

  open: (memberCode?: string) => void
  setMode: (mode: Mode) => void
  toggleMuted: () => void
  scan: (text: string) => void
  answerSwitch: (accepted: boolean) => void
  removeCopy: (id: string) => void
  cancel: () => void
  lend: () => void
  setDamage: (damage: Desk["damage"]) => void
  retryReturn: (entry: ReturnEntry) => void
}

const REPEAT_MS = 2000
const TIMEOUT_MS = 20_000

const COPY_PROBLEMS: Partial<Record<Copy["status"], string>> = {
  on_loan: "sedang dipinjam",
  maintenance: "sedang diperbaiki",
  lost: "tercatat hilang",
  withdrawn: "sudah ditarik dari koleksi",
}

/** A server that never answers must not freeze the queue. */
function ask<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ApiError(0, "NETWORK_ERROR", "Server tidak menjawab. Periksa koneksi Anda.")), TIMEOUT_MS)
  })
  return Promise.race([request<T>(path, method, body), timeout]).finally(() => clearTimeout(timer))
}

const lookUp = (code: string) => ask<ScanResult>(`/api/scan/${encodeURIComponent(code)}`)
const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Server sedang bermasalah. Coba lagi.")
/** No clear answer, so the server may or may not have done it. */
const isUncertain = (error: unknown) => !(error instanceof ApiError) || error.status === 0 || error.status >= 500

/** Why this basket cannot be lent. The server checks again. */
export function basketProblems(member: ScannedMember | null, copies: Copy[]): string[] {
  if (!member) return []
  const problems = member.blocks.map((block) => block.message)
  const room = member.loanLimit - member.activeLoans
  if (room > 0 && copies.length > room) {
    problems.push(`Batas pinjam ${member.loanLimit} buku: hanya bisa menambah ${room} buku lagi. Keluarkan ${copies.length - room} buku dari daftar.`)
  }
  return problems
}

/**
 * The circulation desk. It lives outside React, so the basket and the list of
 * returns survive a visit to another page. Everything that touches the basket
 * runs in one queue in scan order: nothing scanned during a request is lost.
 */
export const createDesk = () =>
  create<Desk>()((set, get) => {
    let queue = Promise.resolve()
    const lastSeen = new Map<string, number>()
    /** One id per basket. It stays the same across retries, so a basket is never lent twice. */
    let checkoutId: string | null = null
    let answer: ((accepted: boolean) => void) | null = null

    const say = (ok: boolean, text: string) => {
      scanFeedback(ok)
      set((state) => ({ notice: { ok, text, n: (state.notice?.n ?? 0) + 1 } }))
    }
    const run = (job: () => Promise<void> | void) => {
      set((state) => ({ busy: state.busy + 1 }))
      queue = queue
        .then(job)
        .catch((error) => say(false, messageOf(error)))
        .finally(() => set((state) => ({ busy: state.busy - 1 })))
    }
    const setBasket = (basket: Partial<Pick<Desk, "member" | "copies">>) => {
      checkoutId = null
      set({ ...basket, done: null })
    }

    /** Limits and fines may have changed elsewhere. Quiet: nobody scanned anything. */
    const refreshMember = async () => {
      const { member } = get()
      const found = member && (await lookUp(member.code).catch(() => null))
      if (found?.kind === "member") set({ member: found.member })
    }

    const pickMember = async (next: ScannedMember) => {
      const { member, copies } = get()
      if (member && member.id !== next.id && copies.length > 0) {
        set({ switchTo: next, asking: true })
        const accepted = await new Promise<boolean>((resolve) => (answer = resolve))
        set({ asking: false })
        if (!accepted) return
      }
      if (member?.id === next.id) set({ member: next })
      else setBasket({ member: next })
      say(next.blocks.length === 0, next.blocks.length === 0 ? `${next.name} dipilih.` : `${next.name} belum boleh meminjam. ${next.blocks[0].message}`)
    }

    const addCopy = (copy: Copy, loan: Loan | null) => {
      const name = `${copy.barcode} "${copy.bookTitle}"`
      const problem = loan ? `sedang dipinjam ${loan.memberName} sampai ${formatDay(loan.dueOn)}` : COPY_PROBLEMS[copy.status]
      const { copies } = get()
      if (copies.some((item) => item.id === copy.id)) return say(false, `${name} sudah ada di daftar.`)
      if (problem) return say(false, `${name} ${problem}.`)
      setBasket({ copies: [...copies, copy] })
      say(true, `${name} ditambahkan.${copy.status === "on_hold" ? " Buku ini ditahan dan hanya dapat dipinjam oleh pemesannya." : ""}`)
    }

    const scanForCheckout = async (code: string) => {
      const found = await lookUp(code)
      if (found.kind === "member") await pickMember(found.member)
      else if (found.kind === "copy") addCopy(found.copy, found.loan)
      else say(false, `Itu ISBN${found.book ? ` "${found.book.title}"` : ""}, bukan kode eksemplar. Scan label BK yang ditempel perpustakaan.`)
    }

    const sendReturn = (entry: ReturnEntry) => {
      const patch = (change: Partial<ReturnEntry>) => set((state) => ({ returns: state.returns.map((row) => (row.id === entry.id ? { ...row, ...change } : row)) }))
      patch({ state: "running", message: undefined })
      run(async () => {
        try {
          const result = await ask<ReturnResult>("/api/loans/return", "POST", entry.input)
          patch({ state: "done", result })
          set((state) => ({ saved: state.saved + 1 }))
          const total = result.fines.reduce((sum, fine) => sum + fine.amount, 0)
          say(true, `"${result.loan.bookTitle}" dikembalikan ${result.loan.memberName}. ${total > 0 ? `Denda ${formatRupiah(total)}.` : "Tidak ada denda."}`)
        } catch (error) {
          patch({ state: "failed", message: messageOf(error), canRetry: isUncertain(error) })
          say(false, `${entry.input.barcode}: ${messageOf(error)}`)
        }
      })
    }

    const scanForReturn = (code: ReturnType<typeof parseCode>) => {
      if (code.kind !== "copy") {
        return say(false, code.kind === "member" ? "Itu kartu anggota. Untuk mengembalikan, cukup scan label buku." : "Itu bukan label buku. Scan label BK yang ditempel perpustakaan.")
      }
      const { damage } = get()
      const damageFee = readRupiah(damage.fee)
      if (damage.on && damageFee === null) {
        return say(false, `${code.value} belum diproses. Isi biaya kerusakan dulu, atau 0 bila gratis.`)
      }
      const input: ReturnInput = damage.on ? { barcode: code.value, condition: "damaged", damageFee: damageFee! } : { barcode: code.value }
      const entry: ReturnEntry = { id: crypto.randomUUID(), input, state: "running" }
      set((state) => ({ returns: [entry, ...state.returns].slice(0, 50), damage: { on: false, fee: "" } }))
      sendReturn(entry)
    }

    return {
      mode: "checkout",
      member: null,
      copies: [],
      switchTo: null,
      asking: false,
      lending: false,
      done: null,
      damage: { on: false, fee: "" },
      returns: [],
      busy: 0,
      notice: null,
      saved: 0,
      muted: false,

      open: (memberCode) => {
        set({ muted: isScanMuted(), notice: null, ...(memberCode ? { mode: "checkout" } : {}) })
        if (memberCode) get().scan(memberCode)
        else run(refreshMember)
      },
      setMode: (mode) => set({ mode, notice: null }),
      toggleMuted: () => {
        const muted = !get().muted
        setScanMuted(muted)
        set({ muted })
      },

      scan: (text) => {
        const code = parseCode(text)
        const { mode } = get()
        const key = `${mode} ${code.value}`
        const now = Date.now()
        const isRepeat = now - (lastSeen.get(key) ?? -REPEAT_MS) < REPEAT_MS
        lastSeen.set(key, now)
        if (!code.value || isRepeat) return
        if (mode === "return") scanForReturn(code)
        else if (code.kind === "unknown") say(false, `Kode "${code.value}" tidak dikenal. Kode buku berawalan BK, kartu anggota berawalan AG.`)
        else run(() => scanForCheckout(code.value))
      },
      answerSwitch: (accepted) => answer?.(accepted),
      removeCopy: (id) =>
        run(() => {
          lastSeen.clear()
          setBasket({ copies: get().copies.filter((copy) => copy.id !== id) })
        }),
      cancel: () => {
        if (get().mode === "return") return set({ damage: { on: false, fee: "" }, notice: null })
        run(() => {
          lastSeen.clear()
          setBasket({ member: null, copies: [] })
          set({ notice: null })
        })
      },

      lend: () =>
        run(async () => {
          const { member, copies } = get()
          if (!member || copies.length === 0) return say(false, member ? "Scan buku yang akan dipinjam." : "Scan kartu anggota dulu.")
          const [problem] = basketProblems(member, copies)
          if (problem) return say(false, problem)
          checkoutId ??= crypto.randomUUID()
          const input: CheckoutInput = { checkoutId, memberId: member.id, copyIds: copies.map((copy) => copy.id) }
          set({ lending: true })
          try {
            const loans = await ask<Loan[]>("/api/loans/checkout", "POST", input)
            setBasket({ member: null, copies: [] })
            set((state) => ({ done: loans, saved: state.saved + 1 }))
            say(true, `${loans.length} buku dipinjamkan kepada ${member.name}, kembali paling lambat ${formatDay(loans[0].dueOn)}.`)
          } catch (error) {
            say(false, isUncertain(error) ? `${messageOf(error)} Daftar buku masih tersimpan. Tekan Pinjamkan lagi; buku tidak akan tercatat dua kali.` : messageOf(error))
            if (!isUncertain(error)) await refreshMember()
          } finally {
            set({ lending: false })
          }
        }),

      setDamage: (damage) => set({ damage }),
      retryReturn: sendReturn,
    }
  })

export const useDesk = createDesk()
