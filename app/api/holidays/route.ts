import { holidaySchema } from "@/lib/schemas/members"
import { readBody, readList, route } from "@/server/api"
import { createHoliday, listHolidays } from "@/server/services/settings"

export const GET = route(["admin", "librarian"], ({ request }) => listHolidays(readList(request, { sort: [], filters: [] })))

export const POST = route(["admin"], async ({ request, user }) => createHoliday(await readBody(request, holidaySchema), user.id))
