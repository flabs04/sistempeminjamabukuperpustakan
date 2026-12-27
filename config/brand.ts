import { BrandMark } from "@/components/brand/logo"

/**
 * The product's identity, in one place. The library's own name is a setting in
 * the database (getLibraryName); this is the fallback used where it is not read.
 * To rebrand: change these, edit the mark and replace app/icon.svg.
 */
export const BRAND = {
  name: "Perpustakaan",
  tagline: "Sistem peminjaman buku perpustakaan",
  mark: BrandMark,
}
