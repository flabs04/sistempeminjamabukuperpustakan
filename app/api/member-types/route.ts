import { memberTypeSchema } from "@/lib/schemas/members"
import { readBody, readList, route } from "@/server/api"
import { createMemberType, listMemberTypes } from "@/server/services/member-types"

export const GET = route(["admin", "librarian"], ({ request }) => listMemberTypes(readList(request, { sort: [], filters: [] })))

export const POST = route(["admin"], async ({ request, user }) => createMemberType(await readBody(request, memberTypeSchema), user.id))
