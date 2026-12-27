import { setPasswordSchema } from "@/lib/schemas/users"
import { readBody, route } from "@/server/api"
import { setPassword } from "@/server/services/users"

export const POST = route<{ id: string }>(["admin"], async ({ request, user, params }) => {
  const { password } = await readBody(request, setPasswordSchema)
  await setPassword(params.id, password, user.id)
})
