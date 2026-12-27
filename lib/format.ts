const RUPIAH = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 })

/** Whole rupiah as text: `1500000` → "Rp 1.500.000", `-1500` → "-Rp 1.500". */
export function formatRupiah(amount: number): string {
  return `${amount < 0 ? "-" : ""}Rp ${RUPIAH.format(Math.abs(amount))}`
}

/** A stored number (`6281234567890`) the way people write it: "0812-3456-7890". Foreign numbers keep their country code. */
export function formatPhone(e164Digits: string): string {
  if (!e164Digits.startsWith("62")) {
    return e164Digits && `+${e164Digits}`
  }
  const local = `0${e164Digits.slice(2)}`
  return [local.slice(0, 4), local.slice(4, 8), local.slice(8)].filter(Boolean).join("-")
}
