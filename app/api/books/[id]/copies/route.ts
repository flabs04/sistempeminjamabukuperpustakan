import { createCopiesSchema } from "@/lib/schemas/catalog"
import { readBody, route } from "@/server/api"
import { createCopies } from "@/server/services/copies"

export const POST = route<{ id: string }>(["admin", "librarian"], async ({ request, user, params }) =>
  createCopies(params.id, await readBody(request, createCopiesSchema), user.id)
)
