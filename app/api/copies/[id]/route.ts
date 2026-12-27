import { updateCopySchema } from "@/lib/schemas/catalog"
import { readBody, route } from "@/server/api"
import { deleteCopy, updateCopy } from "@/server/services/copies"

type Params = { id: string }

export const PATCH = route<Params>(["admin", "librarian"], async ({ request, user, params }) => updateCopy(params.id, await readBody(request, updateCopySchema), user.id))

export const DELETE = route<Params>(["admin", "librarian"], ({ user, params }) => deleteCopy(params.id, user.id))
