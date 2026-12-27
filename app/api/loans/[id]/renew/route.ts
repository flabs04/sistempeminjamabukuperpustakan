import { renewSchema } from "@/lib/schemas/loans"
import { readBody, route } from "@/server/api"
import { renewLoan } from "@/server/services/loans"

export const POST = route<{ id: string }>(["admin", "librarian"], async ({ request, user, params }) => {
  const { dueOn } = await readBody(request, renewSchema)
  return renewLoan(params.id, user.id, new Date(), dueOn)
})
