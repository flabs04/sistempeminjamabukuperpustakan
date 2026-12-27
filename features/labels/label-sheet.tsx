import { useMemo } from "react"

import type { Copy } from "@/lib/schemas/catalog"

import { barcodePath, LABEL_PADDING, labelSize, moduleSize, PAGE, type Sheet } from "./layout"

export type Label = Pick<Copy, "id" | "barcode" | "bookTitle" | "callNumber">

/** Millimetres. `--mm` is 1mm on paper and a fraction of the preview's width on screen. */
const mm = (value: number) => `calc(${value} * var(--mm))`

const line = (size: number): React.CSSProperties => ({ fontSize: mm(size), lineHeight: 1.2 })

function LabelContent({ label, libraryName, width, barHeight }: { label: Label; libraryName: string; width: number; barHeight: number }) {
  const { path, modules } = useMemo(() => barcodePath(label.barcode), [label.barcode])
  return (
    <>
      <span className="max-w-full truncate" style={line(2.3)}>
        {libraryName}
      </span>
      <span className="max-w-full truncate font-semibold" style={line(2.7)}>
        {label.bookTitle}
      </span>
      <svg
        role="img"
        aria-label={`Barcode ${label.barcode}`}
        viewBox={`0 0 ${modules} 1`}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        className="shrink-0"
        style={{ width: mm(moduleSize(width, modules) * modules), height: mm(Math.max(barHeight, 1)) }}
      >
        <path d={path} fill="currentColor" />
      </svg>
      <span className="font-mono font-semibold" style={{ ...line(3), marginTop: mm(0.8) }}>
        {label.barcode}
      </span>
      <span className="max-w-full truncate" style={line(2.7)}>
        {label.callNumber}
      </span>
    </>
  )
}

/** One A4 sheet. `outlined` draws the label edges and a ruler, for the test page. */
export function LabelSheet({ cells, sheet, libraryName, outlined = false }: { cells: (Label | null)[]; sheet: Sheet; libraryName: string; outlined?: boolean }) {
  const { width, height, barHeight } = labelSize(sheet)
  return (
    // Black on white in every theme: this is paper, and scanners need the contrast.
    <div className="relative overflow-hidden bg-white text-black" style={{ width: mm(PAGE.width), height: mm(PAGE.height) }}>
      {cells.map((label, index) => (
        <div
          key={index}
          className="absolute flex flex-col items-center justify-center overflow-hidden text-center"
          style={{
            left: mm(sheet.marginX + (index % sheet.columns) * (width + sheet.gapX)),
            top: mm(sheet.marginY + Math.floor(index / sheet.columns) * (height + sheet.gapY)),
            width: mm(width),
            height: mm(height),
            padding: mm(LABEL_PADDING),
            outline: outlined ? `${mm(0.2)} dashed currentColor` : undefined,
          }}
        >
          {label ? <LabelContent label={label} libraryName={libraryName} width={width} barHeight={barHeight} /> : outlined && <span style={line(4)}>{index + 1}</span>}
        </div>
      ))}
      {outlined && (
        <div className="absolute bg-white text-center" style={{ left: mm(55), bottom: mm(sheet.marginY + height / 2), width: mm(100), borderInline: `${mm(0.3)} solid`, borderBottom: `${mm(0.3)} solid`, ...line(3.5) }}>
          Garis ini harus tepat 100 mm
        </div>
      )}
    </div>
  )
}
