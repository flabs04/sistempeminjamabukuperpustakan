"use client"

import { CameraIcon, CameraOffIcon, ScanBarcodeIcon } from "lucide-react"
import dynamic from "next/dynamic"
import { useId, useImperativeHandle, useRef, useState, type Ref } from "react"

import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"

// The decoder is large, so it loads only when someone opens the camera.
const CameraScanner = dynamic(() => import("./camera-scanner"), { ssr: false })

export interface ScanFieldHandle {
  focus(): void
}

/**
 * One place to scan: a USB or Bluetooth scanner types the code and presses
 * Enter, exactly like a person would, and the camera reports codes directly.
 */
export function ScanField({
  onScan,
  label,
  placeholder = "Scan atau ketik kode, lalu Enter",
  disabled = false,
  autoFocus = false,
  ref,
}: {
  onScan: (code: string) => void
  label: string
  placeholder?: string
  disabled?: boolean
  autoFocus?: boolean
  ref?: Ref<ScanFieldHandle>
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [camera, setCamera] = useState(false)
  useImperativeHandle(ref, () => ({ focus: () => input.current?.focus() }), [])

  function submit() {
    // Read from the field, not state: a scanner can press Enter before React has rendered the last character.
    const code = input.current?.value.trim() ?? ""
    if (input.current) input.current.value = ""
    if (code && !disabled) onScan(code)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <InputGroup className="h-11 flex-1">
          <InputGroupAddon>
            <ScanBarcodeIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            ref={input}
            id={id}
            aria-label={label}
            placeholder={placeholder}
            disabled={disabled}
            autoFocus={autoFocus}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="go"
            className="font-mono"
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.ctrlKey && !event.metaKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                submit()
              }
            }}
          />
        </InputGroup>
        <Button type="button" variant="outline" className="h-11" aria-pressed={camera} disabled={disabled} onClick={() => setCamera((open) => !open)}>
          {camera ? <CameraOffIcon data-icon="inline-start" /> : <CameraIcon data-icon="inline-start" />}
          {camera ? "Tutup kamera" : "Kamera"}
        </Button>
      </div>
      {camera && !disabled && <CameraScanner onScan={onScan} />}
    </div>
  )
}
