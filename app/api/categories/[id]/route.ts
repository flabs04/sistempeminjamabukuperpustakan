import { categorySchema } from "@/lib/schemas/catalog"
import { readBody, route } from "@/server/api"
import { deleteCategory, getCategory, updateCategory } from "@/server/services/catalog-lists"

type Params = { id: string }

export const GET = route<Params>(["admin", "librarian"], ({ params }) => getCategory(params.id))

export const PATCH = route<Params>(["admin", "librarian"], async ({ request, user, params }) => updateCategory(params.id, await readBody(request, categorySchema.partial()), user.id))

export const DELETE = route<Params>(["admin", "librarian"], ({ user, params }) => deleteCategory(params.id, user.id))
