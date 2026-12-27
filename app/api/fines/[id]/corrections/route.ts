import { correctionSchema } from "@/lib/schemas/fines"
import { readBody, route } from "@/server/api"
import { correctFine } from "@/server/services/fines"

export const POST = route<{ id: string }>(["admin"], async ({ request, user, params }) => correctFine(params.id, await readBody(request, correctionSchema), user.id))
