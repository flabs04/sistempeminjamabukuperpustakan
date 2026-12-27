"use client"

import { CalendarIcon } from "lucide-react"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { useMemo } from "react"

import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { currentTime } from "@/lib/clock"

import { dayKey, startOfDay } from "../data/format"

export const RANGE_PRESETS = ["today", "7d", "30d", "month", "90d", "ytd", "12m"] as const
export type RangePreset = (typeof RANGE_PRESETS)[number]

export const RANGE_LABELS: Record<RangePreset, string> = {
  today: "Hari ini",
  "7d": "7 hari terakhir",
  "30d": "30 hari terakhir",
  month: "Bulan ini",
  "90d": "90 hari terakhir",
  ytd: "Sejak awal tahun",
  "12m": "12 bulan terakhir",
}

/** Resolve a preset to an ISO range ending now. Days start at midnight WIB, on the server and in every browser. */
export function resolveRange(preset: RangePreset, now: Date = currentTime()): { from: string; to: string } {
  const [year, month, day] = dayKey(now).split("-").map(Number)
  const starts: Record<RangePreset, Date> = {
    today: startOfDay(year, month - 1, day),
    "7d": startOfDay(year, month - 1, day - 6),
    "30d": startOfDay(year, month - 1, day - 29),
    month: startOfDay(year, month - 1, 1),
    "90d": startOfDay(year, month - 1, day - 89),
    ytd: startOfDay(year, 0, 1),
    "12m": startOfDay(year - 1, month - 1, day + 1),
  }
  return { from: starts[preset].toISOString(), to: now.toISOString() }
}

/** The selected range, kept in the address as `?range=30d` so views can be shared. */
export function useDateRange(fallback: RangePreset = "30d") {
  const [preset, setPreset] = useQueryState("range", parseAsStringLiteral(RANGE_PRESETS).withDefault(fallback))
  const range = useMemo(() => resolveRange(preset), [preset])
  return { preset, setPreset, range }
}

export function DateRangeSelect({ value, onChange }: { value: RangePreset; onChange: (value: RangePreset) => void }) {
  return (
    <Select value={value} onValueChange={(next) => next && onChange(next as RangePreset)}>
      <SelectTrigger className="w-44" aria-label="Rentang tanggal">
        <CalendarIcon />
        <SelectValue>{(selected: RangePreset) => RANGE_LABELS[selected]}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        <SelectGroup>
          {RANGE_PRESETS.map((preset) => (
            <SelectItem key={preset} value={preset}>
              {RANGE_LABELS[preset]}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
