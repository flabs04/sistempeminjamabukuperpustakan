import { memberTypeSchema } from "@/lib/schemas/members"
import { readBody, route } from "@/server/api"
import { deleteMemberType, updateMemberType } from "@/server/services/member-types"

type Params = { id: string }

export const PATCH = route<Params>(["admin"], async ({ request, user, params }) => updateMemberType(params.id, await readBody(request, memberTypeSchema.partial()), user.id))

export const DELETE = route<Params>(["admin"], ({ user, params }) => deleteMemberType(params.id, user.id))
