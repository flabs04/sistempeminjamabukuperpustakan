import type { StaffUser } from "@/lib/schemas/users"

import { createHttpAdapter } from "./http-adapter"

/** Every resource the screens read and write. Add one here when its API exists. */
export type Resources = { users: StaffUser }

export const adapter = createHttpAdapter<Resources>()
