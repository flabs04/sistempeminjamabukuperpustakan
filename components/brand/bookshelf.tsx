import { cn } from "@/lib/utils"

type Tone = "faint" | "soft" | "strong" | "primary"
type Book = { width: number; height: number; tone: Tone; bands?: boolean }

const TONES: Record<Tone, string> = {
  faint: "fill-current opacity-10",
  soft: "fill-current opacity-20",
  strong: "fill-current opacity-35",
  primary: "fill-primary",
}

const UPPER: Book[] = [
  { width: 30, height: 104, tone: "soft", bands: true },
  { width: 22, height: 88, tone: "faint" },
  { width: 38, height: 116, tone: "strong", bands: true },
  { width: 24, height: 96, tone: "soft" },
  { width: 28, height: 110, tone: "primary", bands: true },
  { width: 20, height: 84, tone: "faint" },
  { width: 34, height: 100, tone: "soft", bands: true },
  { width: 26, height: 118, tone: "faint" },
  { width: 40, height: 92, tone: "strong" },
  { width: 24, height: 108, tone: "soft", bands: true },
  { width: 30, height: 98, tone: "faint" },
  { width: 36, height: 114, tone: "soft" },
  { width: 24, height: 90, tone: "strong", bands: true },
]

const LOWER_START: Book[] = [
  { width: 34, height: 96, tone: "strong" },
  { width: 26, height: 112, tone: "faint", bands: true },
  { width: 30, height: 102, tone: "soft" },
  { width: 22, height: 86, tone: "soft", bands: true },
  { width: 36, height: 116, tone: "faint" },
]

const LOWER_END: Book[] = [
  { width: 28, height: 108, tone: "soft", bands: true },
  { width: 38, height: 94, tone: "faint" },
  { width: 24, height: 114, tone: "strong" },
  { width: 30, height: 100, tone: "soft", bands: true },
]

/** Bar widths of the decorative barcode, each followed by a gap of 2. Not a scannable code. */
const BARS = [2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 1, 2, 3, 1]

function Row({ books, start, floor }: { books: Book[]; start: number; floor: number }) {
  return books.map((book, index) => {
    const x = start + books.slice(0, index).reduce((sum, previous) => sum + previous.width + 4, 0)
    const y = floor - book.height
    return (
      <g key={x}>
        <rect x={x} y={y} width={book.width} height={book.height} rx="3" className={TONES[book.tone]} />
        {book.bands && (
          <g className={book.tone === "primary" ? "fill-primary-foreground opacity-70" : "fill-current opacity-25"}>
            <rect x={x + 5} y={y + 14} width={book.width - 10} height="2" />
            <rect x={x + 5} y={y + 20} width={book.width - 10} height="2" />
          </g>
        )}
      </g>
    )
  })
}

/** Decoration for dark panels: two shelves and one book, face out, showing its barcode. Drawn in currentColor and the primary token. */
export function Bookshelf({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 440 320" aria-hidden className={cn("w-full", className)}>
      <Row books={UPPER} start={8} floor={140} />
      <rect y="140" width="440" height="5" className="fill-current opacity-30" />

      <Row books={LOWER_START} start={8} floor={300} />
      <g>
        <rect x="186" y="172" width="96" height="128" rx="5" className="fill-primary" />
        <rect x="186" y="172" width="9" height="128" rx="4" className="fill-primary-foreground opacity-20" />
        <rect x="208" y="190" width="60" height="4" rx="2" className="fill-primary-foreground" />
        <rect x="208" y="200" width="38" height="4" rx="2" className="fill-primary-foreground opacity-60" />
        <rect x="204" y="248" width="68" height="38" rx="3" className="fill-auth-panel-foreground" />
        <g className="fill-auth-panel">
          {BARS.map((width, index) => (
            <rect key={index} x={212 + BARS.slice(0, index).reduce((sum, bar) => sum + bar + 2, 0)} y="254" width={width} height="26" />
          ))}
        </g>
      </g>
      <Row books={LOWER_END} start={300} floor={300} />
      <rect y="300" width="440" height="5" className="fill-current opacity-30" />
    </svg>
  )
}
