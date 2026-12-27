"use client"

import { BarcodeDetector, prepareZXingModule } from "barcode-detector/ponyfill"
import { CameraOffIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Spinner } from "@/components/ui/spinner"

// The decoder is served by this app; the library would fetch it from a public CDN.
const WASM_URL = new URL("zxing-wasm/reader/zxing_reader.wasm", import.meta.url).href

const PAUSE_MS = 150
/** The same code counts again only after it has been out of view this long. */
const REPEAT_MS = 2000

function explain(error: unknown): string {
  const name = error instanceof Error ? error.name : ""
  if (name === "NotAllowedError") return "Izin kamera ditolak. Izinkan kamera untuk situs ini di pengaturan browser, lalu coba lagi."
  if (name === "NotFoundError") return "Kamera tidak ditemukan. Ketik kodenya atau pakai scanner."
  if (name === "NotReadableError") return "Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu, lalu coba lagi."
  return "Kamera tidak dapat dibuka. Ketik kodenya atau pakai scanner."
}

/** Live camera that reports each barcode it sees. Mount it to start, unmount it to release the camera. */
export default function CameraScanner({ onScan }: { onScan: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const report = useRef(onScan)
  const [state, setState] = useState<"starting" | "ready" | { message: string }>("starting")

  useEffect(() => {
    report.current = onScan
  }, [onScan])

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setTimeout> | undefined

    async function run() {
      if (!navigator.mediaDevices?.getUserMedia) {
        // Browsers offer the camera only on secure pages.
        setState({ message: "Kamera hanya dapat dipakai lewat alamat HTTPS." })
        return
      }
      try {
        prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? WASM_URL : prefix + path) } })
        const detector = new BarcodeDetector({ formats: ["code_128", "ean_13"] })
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } } })
        if (stopped || !video.current) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        video.current.srcObject = stream
        await video.current.play()
        setState("ready")

        const lastSeen = new Map<string, number>()
        const look = async () => {
          if (stopped || !video.current) return
          // Reading fails on a frame that is not ready yet; the next one will do.
          const found = await detector.detect(video.current).catch(() => [])
          if (stopped) return
          const now = Date.now()
          for (const { rawValue } of found) {
            const isNew = now - (lastSeen.get(rawValue) ?? 0) > REPEAT_MS
            lastSeen.set(rawValue, now)
            if (isNew) report.current(rawValue)
          }
          timer = setTimeout(look, PAUSE_MS)
        }
        void look()
      } catch (error) {
        stream?.getTracks().forEach((track) => track.stop())
        if (!stopped) setState({ message: explain(error) })
      }
    }
    void run()

    return () => {
      stopped = true
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  if (typeof state === "object") {
    return (
      <Alert variant="destructive">
        <CameraOffIcon />
        <AlertDescription>{state.message}</AlertDescription>
      </Alert>
    )
  }
  return (
    <div className="relative overflow-hidden rounded-xl border bg-muted">
      <video ref={video} muted playsInline aria-label="Gambar kamera untuk scan barcode" className="aspect-video max-h-72 w-full object-cover" />
      <div aria-hidden className="pointer-events-none absolute inset-x-[10%] top-1/2 h-0.5 bg-primary" />
      {state === "starting" && (
        <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Spinner aria-hidden />
          Membuka kamera
        </div>
      )}
    </div>
  )
}
