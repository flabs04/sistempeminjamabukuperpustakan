import { readList, route } from "@/server/api"
import { COPY_FILTERS, COPY_SORTS, listCopies } from "@/server/services/copies"

export const GET = route(["admin", "librarian"], ({ request }) => listCopies(readList(request, { sort: COPY_SORTS, filters: COPY_FILTERS })))
