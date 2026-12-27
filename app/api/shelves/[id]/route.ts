import { shelfSchema } from "@/lib/schemas/catalog"
import { readBody, route } from "@/server/api"
import { deleteShelf, getShelf, updateShelf } from "@/server/services/catalog-lists"

type Params = { id: string }

export const GET = route<Params>(["admin", "librarian"], ({ params }) => getShelf(params.id))

export const PATCH = route<Params>(["admin", "librarian"], async ({ request, user, params }) => updateShelf(params.id, await readBody(request, shelfSchema.partial()), user.id))

export const DELETE = route<Params>(["admin", "librarian"], ({ user, params }) => deleteShelf(params.id, user.id))
