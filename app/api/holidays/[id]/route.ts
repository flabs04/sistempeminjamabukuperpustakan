import { route } from "@/server/api"
import { deleteHoliday } from "@/server/services/settings"

/** A holiday's id is its date. */
export const DELETE = route<{ id: string }>(["admin"], ({ user, params }) => deleteHoliday(params.id, user.id))
