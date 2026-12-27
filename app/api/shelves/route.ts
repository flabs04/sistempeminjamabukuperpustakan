import { shelfSchema } from "@/lib/schemas/catalog"
import { readBody, readList, route } from "@/server/api"
import { createShelf, listShelves } from "@/server/services/catalog-lists"

export const GET = route(["admin", "librarian"], ({ request }) => listShelves(readList(request, { sort: [], filters: [] })))

export const POST = route(["admin", "librarian"], async ({ request, user }) => createShelf(await readBody(request, shelfSchema), user.id))
