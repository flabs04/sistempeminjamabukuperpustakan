import { createUserSchema } from "@/lib/schemas/users"
import { readBody, readList, route } from "@/server/api"
import { createUser, listUsers, USER_FILTERS, USER_SORTS } from "@/server/services/users"

export const GET = route(["admin"], ({ request }) => listUsers(readList(request, { sort: USER_SORTS, filters: USER_FILTERS })))

export const POST = route(["admin"], async ({ request, user }) => createUser(await readBody(request, createUserSchema), user.id))
