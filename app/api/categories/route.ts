import { categorySchema } from "@/lib/schemas/catalog"
import { readBody, readList, route } from "@/server/api"
import { createCategory, listCategories } from "@/server/services/catalog-lists"

export const GET = route(["admin", "librarian"], ({ request }) => listCategories(readList(request, { sort: [], filters: [] })))

export const POST = route(["admin", "librarian"], async ({ request, user }) => createCategory(await readBody(request, categorySchema), user.id))
