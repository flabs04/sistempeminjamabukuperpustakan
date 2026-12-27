"use client"

import { ErrorState } from "@/kit/ui-patterns/query-state"

/** Server errors reach the browser without their message, so this says what to do instead. */
const FAILED = new Error("Server tidak dapat menyiapkan halaman ini. Coba lagi sebentar.")

export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  return <ErrorState error={FAILED} onRetry={retry} className="border bg-card" />
}
