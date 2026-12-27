"use client"

import { Button } from "@/components/ui/button"

import { ErrorScreen } from "./errors/error-screen"

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorScreen
      code="500"
      title="Halaman gagal dimuat"
      description="Server sedang bermasalah. Coba lagi sebentar lagi. Bila tetap gagal, hubungi admin."
      action={
        <Button size="lg" className="h-11 px-4 sm:h-9" onClick={retry}>
          Coba lagi
        </Button>
      }
    />
  )
}
