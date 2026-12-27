import { updateMemberSchema } from "@/lib/schemas/members"
import { readBody, route } from "@/server/api"
import { deleteMember, getMember, updateMember } from "@/server/services/members"

type Params = { id: string }

export const GET = route<Params>(["admin", "librarian"], ({ params }) => getMember(params.id))

export const PATCH = route<Params>(["admin", "librarian"], async ({ request, user, params }) => updateMember(params.id, await readBody(request, updateMemberSchema), user.id))

export const DELETE = route<Params>(["admin", "librarian"], ({ user, params }) => deleteMember(params.id, user.id))
