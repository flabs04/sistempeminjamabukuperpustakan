import { checkoutSchema } from "@/lib/schemas/loans"
import { readBody, route } from "@/server/api"
import { checkout } from "@/server/services/loans"

export const POST = route(["admin", "librarian"], async ({ request, user }) => checkout(await readBody(request, checkoutSchema), user.id))
