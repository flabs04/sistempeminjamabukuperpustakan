import { readList, route } from "@/server/api"
import { FINE_FILTERS, FINE_SORTS, listFines } from "@/server/services/fines"

export const GET = route(["admin", "librarian"], ({ request }) => listFines(readList(request, { sort: FINE_SORTS, filters: FINE_FILTERS })))
