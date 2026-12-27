import "server-only"

import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"

import type { CurrentUser, Role } from "@/lib/roles"

import { auth } from "./auth"

/** The signed-in user, or null. Read from the database once per request. */
export const currentUser = cache(async (): Promise<CurrentUser | null> => {
  // Read first: this marks the page as dynamic, so `next build` stops here and never opens a database.
  const requestHeaders = await headers()
  const session = await auth().api.getSession({ headers: requestHeaders })
  if (!session?.user.isActive) {
    return null
  }
  const { id, name, email, role } = session.user
  return { id, name, email, role: role as Role }
})

/** For pages: sends visitors to sign in, and people without the role to the 403 page. */
export async function requirePageUser(roles?: readonly Role[]): Promise<CurrentUser> {
  const user = await currentUser()
  if (!user) {
    redirect("/sign-in")
  }
  if (roles && !roles.includes(user.role)) {
    redirect("/errors/forbidden")
  }
  return user
}
