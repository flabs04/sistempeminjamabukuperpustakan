import { route } from "@/server/api"
import { scan } from "@/server/services/scan"

export const GET = route<{ code: string }>(["admin", "librarian"], ({ params }) => scan(params.code))
