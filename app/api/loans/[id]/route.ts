import { route } from "@/server/api"
import { getLoan } from "@/server/services/loans"

export const GET = route<{ id: string }>(["admin", "librarian"], ({ params }) => getLoan(params.id))
