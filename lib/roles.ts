/** Staff roles, shared by the server checks and the screens. */
export const ROLES = ["admin", "librarian", "viewer"] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  librarian: "Petugas",
  viewer: "Pimpinan",
}

export interface CurrentUser {
  id: string
  name: string
  email: string
  role: Role
}
