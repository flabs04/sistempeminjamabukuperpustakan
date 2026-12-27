/** What a scanned or typed code refers to. The shape decides the kind; the database decides whether it exists. */
export type Code = { kind: "copy" | "member" | "isbn"; value: string } | { kind: "unknown"; value: string }

function checkDigit13(first12: string): string {
  const sum = Array.from(first12).reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0)
  return String((10 - (sum % 10)) % 10)
}

/** ISBN-13 from an ISBN-10 or ISBN-13 with or without dashes; null when the check digit is wrong. */
export function normalizeIsbn(text: string): string | null {
  const isbn = text.replace(/[\s-]/g, "").toUpperCase()
  if (/^97[89]\d{10}$/.test(isbn)) {
    return checkDigit13(isbn.slice(0, 12)) === isbn[12] ? isbn : null
  }
  if (/^\d{9}[\dX]$/.test(isbn)) {
    const sum = Array.from(isbn).reduce((total, digit, index) => total + (digit === "X" ? 10 : Number(digit)) * (10 - index), 0)
    const first12 = `978${isbn.slice(0, 9)}`
    return sum % 11 === 0 ? first12 + checkDigit13(first12) : null
  }
  return null
}

export function parseCode(text: string): Code {
  const value = text.trim().toUpperCase()
  if (/^BK\d{6,}$/.test(value)) return { kind: "copy", value }
  if (/^AG\d{6,}$/.test(value)) return { kind: "member", value }
  const isbn = normalizeIsbn(value)
  return isbn ? { kind: "isbn", value: isbn } : { kind: "unknown", value }
}
