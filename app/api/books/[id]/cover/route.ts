import { route } from "@/server/api"
import { AppError } from "@/server/errors"
import { setCover } from "@/server/services/books"
import { COVER_MAX_BYTES, coverTooLarge } from "@/server/services/cover-files"

type Params = { id: string }

/** Multipart adds boundaries and headers around the file. */
const BODY_MAX_BYTES = COVER_MAX_BYTES + 16 * 1024

/** Stops reading once the body is too big, whatever Content-Length says. */
async function readFile(request: Request): Promise<Uint8Array> {
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  const reader = request.body?.getReader()
  for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
    size += part.value.byteLength
    if (size > BODY_MAX_BYTES) {
      await reader?.cancel()
      throw coverTooLarge()
    }
    chunks.push(part.value)
  }
  const headers = { "content-type": request.headers.get("content-type") ?? "" }
  const form = await new Response(new Blob(chunks), { headers }).formData().catch(() => null)
  const file = form?.get("file")
  if (!(file instanceof File)) {
    throw new AppError(400, "VALIDATION_ERROR", "Pilih file gambar dulu.")
  }
  return new Uint8Array(await file.arrayBuffer())
}

export const POST = route<Params>(["admin", "librarian"], async ({ request, user, params }) => setCover(params.id, await readFile(request), user.id))

export const DELETE = route<Params>(["admin", "librarian"], ({ user, params }) => setCover(params.id, null, user.id))
