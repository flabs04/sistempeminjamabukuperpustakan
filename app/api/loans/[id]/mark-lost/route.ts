import { markLostSchema } from "@/lib/schemas/loans"
import { readBody, route } from "@/server/api"
import { markLost } from "@/server/services/loans"

export const POST = route<{ id: string }>(["admin", "librarian"], async ({ request, user, params }) => {
  const { fee } = await readBody(request, markLostSchema)
  return markLost(params.id, fee, user.id)
})
