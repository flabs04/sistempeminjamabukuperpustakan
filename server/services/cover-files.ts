import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"

import { AppError, notFound } from "../errors"

export const COVER_MAX_BYTES = 2 * 1024 * 1024

const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const
type Extension = keyof typeof TYPES

/** Exactly the names `saveCoverFile` makes, so no other path can be asked for. */
const FILE_NAME = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp)$/

const folder = () => path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR || "storage/uploads", "covers")

/** Decided from the first bytes; the browser's file name and type are never trusted. */
function imageType(bytes: Uint8Array): Extension | null {
  const at = (offset: number, ...expected: number[]) => expected.every((byte, index) => bytes[offset + index] === byte)
  if (at(0, 0xff, 0xd8, 0xff)) return "jpg"
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png"
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "webp"
  return null
}

export const coverTooLarge = () => new AppError(413, "FILE_TOO_LARGE", "Ukuran gambar maksimal 2 MB.")

export async function saveCoverFile(bytes: Uint8Array): Promise<string> {
  if (bytes.byteLength > COVER_MAX_BYTES) {
    throw coverTooLarge()
  }
  const type = imageType(bytes)
  if (!type) {
    throw new AppError(400, "VALIDATION_ERROR", "File ini bukan gambar JPEG, PNG, atau WebP.")
  }
  const name = `${crypto.randomUUID()}.${type}`
  await mkdir(folder(), { recursive: true })
  await writeFile(path.join(folder(), name), bytes)
  return name
}

/** A file that cannot be removed only wastes space, so it never fails a change that was already saved. */
export async function removeCoverFile(name: string | null): Promise<void> {
  if (name && FILE_NAME.test(name)) {
    await rm(path.join(folder(), name), { force: true }).catch((error) => console.error("Cover file not removed", name, error))
  }
}

export async function readCoverFile(name: string): Promise<{ bytes: Uint8Array<ArrayBuffer>; type: string }> {
  const extension = FILE_NAME.exec(name)?.[1] as Extension | undefined
  if (!extension) throw notFound("Sampul")
  try {
    return { bytes: new Uint8Array(await readFile(path.join(folder(), name))), type: TYPES[extension] }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw notFound("Sampul")
    throw error
  }
}
