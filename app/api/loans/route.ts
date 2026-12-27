import { readList, route } from "@/server/api"
import { listLoans, LOAN_FILTERS, LOAN_SORTS } from "@/server/services/loans"

export const GET = route(["admin", "librarian"], ({ request }) => listLoans(readList(request, { sort: LOAN_SORTS, filters: LOAN_FILTERS })))
