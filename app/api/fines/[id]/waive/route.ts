import { waiveSchema } from "@/lib/schemas/fines"
import { readBody, route } from "@/server/api"
import { waiveFine } from "@/server/services/fines"

export const POST = route<{ id: string }>(["admin"], async ({ request, user, params }) => {
  const { reason } = await readBody(request, waiveSchema)
  return waiveFine(params.id, reason, user.id)
})
