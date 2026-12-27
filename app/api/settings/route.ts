import { librarySettingsSchema } from "@/lib/schemas/members"
import { readBody, route } from "@/server/api"
import { getLibrarySettings, updateLibrarySettings } from "@/server/services/settings"

export const GET = route(["admin", "librarian"], () => getLibrarySettings())

export const PATCH = route(["admin"], async ({ request, user }) => updateLibrarySettings(await readBody(request, librarySettingsSchema.partial()), user.id))
