"use client"

import {
  BanIcon,
  CheckIcon,
  LayoutTemplateIcon,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  RotateCcwIcon,
  SunIcon,
  TypeIcon,
} from "lucide-react"
import { useTheme } from "next-themes"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { crossFade } from "@/kit/customizer/cross-fade"
import {
  useCustomizer,
  useKitTheme,
} from "@/kit/customizer/customizer-provider"
import { findPreset } from "@/kit/customizer/presets"
import type { CustomizerSettings } from "@/kit/customizer/settings"
import {
  SettingsCard,
  SettingsHero,
  SettingsSkeleton,
} from "@/kit/settings/section"
import { Segmented } from "@/kit/ui-patterns/segmented"
import { StatusBadge } from "@/kit/ui-patterns/status-badge"
import { cn } from "@/lib/utils"

import { FIT_HERO, SETTINGS_PAGE } from "./fit-hero"

/**
 * The header customizer at full size: the same settings store, so a change
 * here shows in the header panel and the other way round. Changes apply at
 * once and are saved in this browser, so there is no save bar.
 */

const RADIUS_OPTIONS = [
  { value: "0rem", label: "", icon: BanIcon, ariaLabel: "Tanpa lengkungan" },
  { value: "0.375rem", label: "SM" },
  { value: "0.625rem", label: "MD" },
  { value: "0.875rem", label: "LG" },
]

/** A preset's own radius, snapped to the nearest option offered (as the header panel does). */
function nearestRadius(radius: string): string {
  const rem = radius.endsWith("px")
    ? parseFloat(radius) / 16
    : parseFloat(radius)
  return RADIUS_OPTIONS.reduce((best, option) =>
    Math.abs(parseFloat(option.value) - rem) <
    Math.abs(parseFloat(best.value) - rem)
      ? option
      : best
  ).value
}

/** The app's own theme has the template's name in config/theme.ts. */
const presetName = (preset: { id: string; name: string }) =>
  preset.id === "default" ? "Bawaan" : preset.name

function Row({
  label,
  description,
  children,
}: {
  label: string
  description?: string
  children: React.ReactNode
}) {
  return (
    // Label and control share a line only when the card leaves the label room (576px), not by screen width: beside the sidebar and the settings menu a 1024px screen leaves under 500px.
    <div className="@container/row border-b py-4 first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex flex-col gap-2 @xl/row:flex-row @xl/row:items-center @xl/row:justify-between @xl/row:gap-6">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">{label}</span>
          {description && (
            <span className="text-sm text-muted-foreground">{description}</span>
          )}
        </div>
        <div className="w-full shrink-0 @xl/row:w-80">{children}</div>
      </div>
    </div>
  )
}

/** A small slice of the app in the current theme, so a change reads before you leave the page. */
function LivePreview() {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm text-muted-foreground">Pratinjau</span>
      <div
        inert
        className="flex overflow-hidden rounded-xl bg-page shadow-(--surface-shadow) ring-1 ring-foreground/5"
      >
        <div
          className="hidden w-28 shrink-0 flex-col gap-1.5 border-e bg-sidebar p-2.5 sm:flex"
          aria-hidden
        >
          <span className="mb-1 h-2 w-14 rounded-full bg-sidebar-foreground/30" />
          <span className="flex h-6 items-center rounded-md bg-sidebar-accent px-2">
            <span className="h-1.5 w-12 rounded-full bg-sidebar-primary" />
          </span>
          {[16, 12, 14, 10].map((width, index) => (
            <span key={index} className="flex h-6 items-center px-2">
              <span
                className="h-1.5 rounded-full bg-sidebar-foreground/20"
                style={{ width: width * 4 }}
              />
            </span>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-3">
          <div className="flex flex-col gap-3 rounded-lg bg-card p-3 shadow-(--surface-shadow)">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">Contoh kartu</span>
              <span className="text-xs text-muted-foreground">
                Teks pendukung dan warna status
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge tone="success">Tersedia</StatusBadge>
              <StatusBadge tone="info">Dipinjam</StatusBadge>
              <StatusBadge tone="danger">Telat</StatusBadge>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm">Tombol utama</Button>
            <Button size="sm" variant="outline">
              Tombol biasa
            </Button>
            <Switch
              defaultChecked
              aria-label="Contoh sakelar"
              className="ms-auto"
            />
          </div>
        </div>
      </div>
    </div>
  )
}

export function AppearanceSettingsPage() {
  const settings = useCustomizer((state) => state)
  const { presets, fonts } = useKitTheme()
  const { theme, resolvedTheme, setTheme } = useTheme()
  const set = (patch: Partial<CustomizerSettings>) => settings.set(patch)
  const current = settings.custom ? null : findPreset(presets, settings.preset)
  const fontItems = fonts.map((font) => ({ value: font.id, label: font.label }))
  const mode = (theme ?? "system") as "light" | "dark" | "system"

  // Saved settings and the colour mode are read in the browser, so wait for them rather than flash the defaults.
  if (!settings.hydrated) {
    return <SettingsSkeleton />
  }

  return (
    <div className={SETTINGS_PAGE}>
      <SettingsHero aside={<LivePreview />} className={FIT_HERO}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground">
            Tampilan sekarang
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="-me-2 text-muted-foreground"
            onClick={() => {
              crossFade(() => {
                settings.reset()
                setTheme("light")
              })
              toast.add({
                type: "success",
                title: "Tampilan dikembalikan",
                description: "Semua pilihan kembali ke setelan bawaan.",
              })
            }}
          >
            <RotateCcwIcon data-icon="inline-start" />
            Kembalikan
          </Button>
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-heading text-2xl font-semibold tracking-tight">
            {current ? presetName(current) : "Tema impor"}
          </span>
          <span className="text-sm text-muted-foreground">
            Mode {resolvedTheme === "dark" ? "gelap" : "terang"}
            {mode === "system" ? " (mengikuti perangkat)" : ""} ·{" "}
            {fonts.find((font) => font.id === settings.font)?.label} ·{" "}
            {settings.layout === "top" ? "menu atas" : "menu samping"}
          </span>
        </div>
        {current && (
          <div
            className="flex h-8 overflow-hidden rounded-lg ring-1 ring-foreground/10"
            aria-hidden
          >
            {current.swatches.map((color, index) => (
              // The preset's own colours: data, not styling.
              <span
                key={index}
                className="flex-1"
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        )}
        <p className="mt-auto text-sm text-muted-foreground">
          Pilihan langsung berlaku dan hanya tersimpan di browser ini. Pengguna
          lain tidak terpengaruh.
        </p>
      </SettingsHero>

      <SettingsCard
        icon={PaletteIcon}
        title="Tema"
        description="Warna latar, tombol, dan status. Setiap tema membawa lengkungan sudutnya sendiri."
      >
        <div className="@container/presets flex flex-col gap-5">
          {/* Nine presets: a list on phones, then always three across (stacked tiles while narrow), so no row is left with one. */}
          <div
            className="grid gap-2 @sm/presets:grid-cols-3"
            role="radiogroup"
            aria-label="Pilihan tema"
          >
            {presets.map((preset) => {
              const selected = !settings.custom && preset.id === settings.preset
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() =>
                    crossFade(() =>
                      set({
                        preset: preset.id,
                        custom: null,
                        radius: nearestRadius(preset.radius),
                      })
                    )
                  }
                  className={cn(
                    "group/preset relative flex items-center gap-3 rounded-xl @sm/presets:flex-col @sm/presets:items-stretch @sm/presets:gap-2 @3xl/presets:flex-row @3xl/presets:items-center @3xl/presets:gap-3 bg-muted/40 p-2.5 text-start ring-1 ring-transparent transition-[background-color,box-shadow] duration-150 outline-none hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50",
                    selected &&
                      "bg-card shadow-(--surface-shadow) ring-2 ring-primary hover:bg-card"
                  )}
                >
                  <span
                    className="flex h-9 w-16 shrink-0 overflow-hidden rounded-md ring-1 ring-foreground/10 @sm/presets:h-8 @sm/presets:w-full @3xl/presets:h-9 @3xl/presets:w-16"
                    aria-hidden
                  >
                    {preset.swatches.map((color, index) => (
                      <span
                        key={index}
                        className="flex-1"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </span>
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {presetName(preset)}
                    </span>
                    <span
                      className={cn(
                        // Stacked tiles carry the tick on the swatch, so the name keeps the full width.
                        "flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-card transition-[opacity,scale] duration-150 @sm/presets:absolute @sm/presets:end-4 @sm/presets:top-4.5 @3xl/presets:static @3xl/presets:ring-0",
                        selected
                          ? "scale-100 opacity-100"
                          : "scale-75 opacity-0"
                      )}
                    >
                      <CheckIcon className="size-3" strokeWidth={3} />
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
          <div className="flex flex-col border-t pt-4">
            <Row
              label="Mode warna"
              description="Pilih Perangkat untuk mengikuti setelan HP atau komputer Anda."
            >
              <Segmented
                aria-label="Mode warna"
                size="default"
                value={mode}
                onChange={(next) => crossFade(() => setTheme(next))}
                options={[
                  { value: "light", label: "Terang", icon: SunIcon },
                  { value: "dark", label: "Gelap", icon: MoonIcon },
                  { value: "system", label: "Perangkat", icon: MonitorIcon },
                ]}
              />
            </Row>
            <Row
              label="Lengkungan sudut"
              description="Kartu, tombol, dan kolom isian."
            >
              <Segmented
                aria-label="Lengkungan sudut"
                size="default"
                value={settings.radius}
                onChange={(radius) => set({ radius })}
                options={RADIUS_OPTIONS}
              />
            </Row>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard
        icon={TypeIcon}
        tone="two"
        title="Teks"
        description="Jenis huruf dan ukuran seluruh tampilan."
      >
        <FieldGroup className="gap-0">
          <Row
            label="Jenis huruf"
            description="Angka besar dan kode tetap memakai huruf berlebar sama."
          >
            <Field>
              <FieldLabel htmlFor="appearance-font" className="sr-only">
                Jenis huruf
              </FieldLabel>
              <Select
                items={fontItems}
                value={settings.font}
                onValueChange={(value) =>
                  value && set({ font: value as CustomizerSettings["font"] })
                }
              >
                <SelectTrigger id="appearance-font" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {fontItems.map((font) => (
                      <SelectItem key={font.value} value={font.value}>
                        {font.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          </Row>
          <Row
            label="Ukuran"
            description="Kecil memuat lebih banyak; besar lebih mudah dibaca."
          >
            <Segmented
              aria-label="Ukuran"
              size="default"
              value={settings.scale}
              onChange={(scale) => set({ scale })}
              options={[
                { value: "sm", label: "Kecil" },
                { value: "md", label: "Sedang" },
                { value: "lg", label: "Besar" },
              ]}
            />
          </Row>
        </FieldGroup>
      </SettingsCard>

      <SettingsCard
        icon={LayoutTemplateIcon}
        tone="three"
        title="Tata letak"
        description="Letak menu dan lebar halaman."
      >
        <div className="flex flex-col">
          <Row label="Letak menu">
            <Segmented
              aria-label="Letak menu"
              size="default"
              value={settings.layout}
              onChange={(layout) => set({ layout })}
              options={[
                { value: "sidebar", label: "Samping" },
                { value: "top", label: "Atas" },
              ]}
            />
          </Row>
          {settings.layout === "sidebar" && (
            <>
              <Row label="Gaya menu samping">
                <Segmented
                  aria-label="Gaya menu samping"
                  size="default"
                  value={settings.sidebarVariant}
                  onChange={(sidebarVariant) => set({ sidebarVariant })}
                  options={[
                    { value: "sidebar", label: "Rata" },
                    { value: "inset", label: "Menjorok" },
                    { value: "floating", label: "Mengambang" },
                  ]}
                />
              </Row>
              <Row
                label="Menu samping saat diciutkan"
                description="Ciutkan dengan Ctrl+B (⌘B di Mac)."
              >
                <Segmented
                  aria-label="Menu samping saat diciutkan"
                  size="default"
                  value={settings.sidebarCollapsible}
                  onChange={(sidebarCollapsible) => set({ sidebarCollapsible })}
                  options={[
                    { value: "icon", label: "Ikon" },
                    { value: "offcanvas", label: "Tersembunyi" },
                  ]}
                />
              </Row>
            </>
          )}
          <Row
            label="Lebar halaman"
            description="Ringkas menengahkan halaman di layar yang sangat lebar."
          >
            <Segmented
              aria-label="Lebar halaman"
              size="default"
              value={settings.contentWidth}
              onChange={(contentWidth) => set({ contentWidth })}
              options={[
                { value: "contained", label: "Ringkas" },
                { value: "full", label: "Penuh" },
              ]}
            />
          </Row>
        </div>
      </SettingsCard>
    </div>
  )
}
