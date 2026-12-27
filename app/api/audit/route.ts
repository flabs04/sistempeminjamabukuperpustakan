import { readList, route } from "@/server/api"
import { AUDIT_FILTERS, listAudit } from "@/server/services/audit-list"

export const GET = route(["admin"], ({ request }) => listAudit(readList(request, { sort: [], filters: AUDIT_FILTERS })))
