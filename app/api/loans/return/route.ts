import { returnSchema } from "@/lib/schemas/loans"
import { readBody, route } from "@/server/api"
import { returnCopy } from "@/server/services/loans"

export const POST = route(["admin", "librarian"], async ({ request, user }) => returnCopy(await readBody(request, returnSchema), user.id))
