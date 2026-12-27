import { route } from "@/server/api"
import { getBadges } from "@/server/services/summary"

export const GET = route(["admin", "librarian"], () => getBadges())
