import { errorResponse } from "@/server/api"
import { AppError } from "@/server/errors"
import { readCoverFile } from "@/server/services/cover-files"
import { currentUser } from "@/server/session"

/** Not wrapped in `route()`, which always answers with JSON. */
export async function GET(_request: Request, context: { params: Promise<{ file: string }> }): Promise<Response> {
  try {
    const user = await currentUser()
    if (!user) {
      throw new AppError(401, "UNAUTHENTICATED", "Sesi Anda berakhir. Silakan masuk lagi.")
    }
    if (user.role !== "admin" && user.role !== "librarian") {
      throw new AppError(403, "FORBIDDEN", "Anda tidak punya akses untuk melakukan ini.")
    }
    const { bytes, type } = await readCoverFile((await context.params).file)
    // A new cover gets a new file name, so this one never changes.
    return new Response(bytes, { headers: { "content-type": type, "x-content-type-options": "nosniff", "cache-control": "private, max-age=31536000, immutable" } })
  } catch (error) {
    return errorResponse(error)
  }
}
