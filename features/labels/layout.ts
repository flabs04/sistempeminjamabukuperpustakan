import { code128 } from "bwip-js/browser"

/** Everything about one A4 sheet of labels, in millimetres. */
export const PAGE = { width: 210, height: 297 }

export interface Sheet {
  columns: number
  rows: number
  marginX: number
  marginY: number
  gapX: number
  gapY: number
  /** First free position on the first sheet, counted from 1, row by row. */
  start: number
}

/** The common 3 × 8 sheet: labels of about 64 × 34 mm. */
export const DEFAULT_SHEET: Sheet = { columns: 3, rows: 8, marginX: 7, marginY: 13, gapX: 2.5, gapY: 0, start: 1 }

/** Quiet zone on each side, in widths of the narrowest bar. */
export const QUIET_MODULES = 10
export const LABEL_PADDING = 2
/** Library name, title, code and call number, around the bars. */
export const TEXT_HEIGHT = 14
/** Below this many millimetres per bar, office printers and phone cameras become unreliable. */
export const SAFE_MODULE = 0.25
export const SAFE_BAR_HEIGHT = 8
const MAX_MODULE = 0.4

export function labelSize(sheet: Sheet) {
  const width = (PAGE.width - 2 * sheet.marginX - (sheet.columns - 1) * sheet.gapX) / sheet.columns
  const height = (PAGE.height - 2 * sheet.marginY - (sheet.rows - 1) * sheet.gapY) / sheet.rows
  return { width, height, barHeight: Math.min(height - 2 * LABEL_PADDING - TEXT_HEIGHT, 16) }
}

/** Splits labels over sheets; a used position is null. */
export function toPages<T>(items: T[], sheet: Sheet): (T | null)[][] {
  const perPage = sheet.columns * sheet.rows
  const cells = [...Array<null>(sheet.start - 1).fill(null), ...items]
  return Array.from({ length: Math.ceil(cells.length / perPage) }, (_, page) => cells.slice(page * perPage, (page + 1) * perPage))
}

/** Code 128 as an SVG path one unit high, where one unit across is the narrowest bar. */
export function barcodePath(text: string): { path: string; modules: number } {
  let modules = 0
  let path = ""
  code128(
    { bcid: "code128", text, scale: 1 },
    {
      scale: () => null,
      measure: () => ({ width: 0, ascent: 0, descent: 0 }),
      init: (width) => {
        modules = width + 2 * QUIET_MODULES
      },
      // bwip-js gives the middle of each bar, rounded up when its width is odd.
      line: (x, _y0, _x1, _y1, width) => {
        path += `M${x - Math.ceil(width / 2) + QUIET_MODULES} 0h${width}v1h-${width}z`
      },
      polygon: () => {},
      hexagon: () => {},
      ellipse: () => {},
      fill: () => {},
      text: () => {},
      end: () => {},
    }
  )
  return { path, modules }
}

/** Millimetres per module, so the bars and both quiet zones fit the label. */
export const moduleSize = (labelWidth: number, modules: number) => Math.min(MAX_MODULE, (labelWidth - 2 * LABEL_PADDING) / modules)
