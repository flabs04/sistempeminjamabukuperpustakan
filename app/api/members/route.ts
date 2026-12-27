import { memberSchema } from "@/lib/schemas/members"
import { readBody, readList, route } from "@/server/api"
import { createMember, listMembers, MEMBER_FILTERS, MEMBER_SORTS } from "@/server/services/members"

export const GET = route(["admin", "librarian"], ({ request }) => listMembers(readList(request, { sort: MEMBER_SORTS, filters: MEMBER_FILTERS })))

export const POST = route(["admin", "librarian"], async ({ request, user }) => createMember(await readBody(request, memberSchema), user.id))
