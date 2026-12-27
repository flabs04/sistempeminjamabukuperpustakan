import { updateUserSchema } from "@/lib/schemas/users"
import { readBody, route } from "@/server/api"
import { getUser, updateUser } from "@/server/services/users"

type Params = { id: string }

export const GET = route<Params>(["admin"], ({ params }) => getUser(params.id))

export const PATCH = route<Params>(["admin"], async ({ request, user, params }) => updateUser(params.id, await readBody(request, updateUserSchema), user.id))
