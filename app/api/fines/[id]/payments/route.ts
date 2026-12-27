import { paymentSchema } from "@/lib/schemas/fines"
import { readBody, route } from "@/server/api"
import { payFine } from "@/server/services/fines"

export const POST = route<{ id: string }>(["admin", "librarian"], async ({ request, user, params }) => payFine(params.id, await readBody(request, paymentSchema), user.id))
