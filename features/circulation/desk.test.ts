import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Copy } from "@/lib/schemas/catalog"
import type { ScannedMember } from "@/lib/schemas/loans"

import { createDesk } from "./desk"

const member = (code: string, extra = {}) => ({ id: code, code, name: `Anggota ${code}`, activeLoans: 0, loanLimit: 2, unpaidFines: 0, dueOn: "2027-01-08", blocks: [], ...extra }) as unknown as ScannedMember
const copy = (barcode: string) => ({ id: barcode, barcode, bookTitle: `Judul ${barcode}`, status: "available" }) as unknown as Copy

/** Requests that reached the "server", and how it answers writes. */
let sent: { path: string; body: { checkoutId: string; memberId: string; copyIds: string[]; barcode?: string; damageFee?: number } }[]
let onWrite: () => Response | Promise<Response>
const ok = (body: unknown) => Response.json(body)
const lent = () => ok([{ dueOn: "2027-01-08", memberName: "Anggota" }])
const returned = () => ok({ loan: { bookTitle: "Judul", memberName: "Anggota" }, fines: [], copyStatus: "available" })

beforeEach(() => {
  sent = []
  onWrite = lent
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    if (init.method === "POST") {
      sent.push({ path, body: JSON.parse(String(init.body)) })
      return onWrite()
    }
    const code = path.split("/").pop()!
    return ok(code.startsWith("AG") ? { kind: "member", member: member(code) } : { kind: "copy", copy: copy(code), loan: null })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const idle = (desk: ReturnType<typeof createDesk>) => vi.waitFor(() => expect(desk.getState().busy).toBe(0))

describe("checkout", () => {
  it("lends what was scanned before the confirm, and keeps later scans for the next basket", async () => {
    const desk = createDesk()
    for (const code of ["BK000001", "AG000001", "BK000002"]) desk.getState().scan(code)
    desk.getState().lend()
    desk.getState().scan("BK000003")
    await idle(desk)
    expect(sent).toMatchObject([{ path: "/api/loans/checkout", body: { memberId: "AG000001", copyIds: ["BK000001", "BK000002"] } }])
    expect(desk.getState()).toMatchObject({ member: null, copies: [{ barcode: "BK000003" }] })
  })

  it("keeps the basket and its id when the network fails, and takes a new id once the basket changes", async () => {
    const desk = createDesk()
    const lend = async () => {
      desk.getState().lend()
      await idle(desk)
    }
    onWrite = () => Promise.reject(new TypeError("offline"))
    desk.getState().scan("AG000001")
    desk.getState().scan("BK000001")
    await lend()
    expect(desk.getState()).toMatchObject({ copies: [{ barcode: "BK000001" }], notice: { ok: false } })
    await lend()
    desk.getState().scan("BK000002")
    onWrite = lent
    await lend()
    const ids = sent.map((request) => request.body.checkoutId)
    expect(ids[1]).toBe(ids[0])
    expect(ids[2]).not.toBe(ids[0])
    expect(desk.getState()).toMatchObject({ member: null, copies: [], saved: 1 })
  })

  it("asks before giving a filled basket to someone else, and waits with later scans", async () => {
    const desk = createDesk()
    for (const code of ["AG000001", "BK000001", "AG000002", "BK000002"]) desk.getState().scan(code)
    await vi.waitFor(() => expect(desk.getState().asking).toBe(true))
    expect(desk.getState().copies).toHaveLength(1)
    desk.getState().answerSwitch(false)
    await idle(desk)
    expect(desk.getState()).toMatchObject({ member: { code: "AG000001" }, copies: [{}, {}] })
    // One more than the limit of two is never sent.
    desk.getState().scan("BK000003")
    desk.getState().lend()
    await idle(desk)
    expect(sent).toHaveLength(0)
  })
})

describe("return", () => {
  it("ignores the same code within two seconds", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    onWrite = returned
    const desk = createDesk()
    desk.getState().setMode("return")
    desk.getState().scan("BK000001")
    desk.getState().scan("bk000001 ")
    vi.setSystemTime(Date.now() + 2000)
    desk.getState().scan("BK000001")
    await idle(desk)
    expect(sent).toHaveLength(2)
  })

  it("marks only the next book as damaged, and only with a readable fee", async () => {
    onWrite = returned
    const desk = createDesk()
    desk.getState().setMode("return")
    desk.getState().setDamage({ on: true, fee: "" })
    desk.getState().scan("BK000001")
    expect(desk.getState().returns).toHaveLength(0)
    desk.getState().setDamage({ on: true, fee: "25.000" })
    desk.getState().scan("BK000002")
    desk.getState().scan("BK000003")
    await idle(desk)
    expect(sent.map((request) => request.body)).toEqual([{ barcode: "BK000002", condition: "damaged", damageFee: 25_000 }, { barcode: "BK000003" }])
    expect(desk.getState().returns.map((entry) => entry.input.barcode)).toEqual(["BK000003", "BK000002"])
  })
})
