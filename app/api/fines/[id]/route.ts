import { route } from "@/server/api"
import { getFine } from "@/server/services/fines"

export const GET = route<{ id: string }>(["admin", "librarian"], ({ params }) => getFine(params.id))
