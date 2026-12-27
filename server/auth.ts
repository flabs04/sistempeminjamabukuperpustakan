import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"
import { eq } from "drizzle-orm"

import { PASSWORD_MINIMUM } from "@/lib/schemas/users"

import { db } from "./db"
import * as schema from "./db/schema"

function create() {
  return betterAuth({
    database: drizzleAdapter(db(), { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      // Only an admin creates accounts (server/services/users.ts).
      disableSignUp: true,
      minPasswordLength: PASSWORD_MINIMUM,
      maxPasswordLength: 128,
    },
    user: {
      additionalFields: {
        // `input: false` stops anyone from setting these through Better Auth's own endpoints.
        role: { type: "string", required: true, input: false },
        isActive: { type: "boolean", required: true, input: false },
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    // Per address, and a whole library shares one: 20 staff must be able to sign in at opening time.
    rateLimit: { customRules: { "/sign-in/email": { window: 60, max: 30 } } },
    // Only an admin edits names, through /api/users, where it is validated and audited.
    disabledPaths: ["/update-user"],
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const [owner] = await db().select({ isActive: schema.user.isActive }).from(schema.user).where(eq(schema.user.id, session.userId))
            if (!owner?.isActive) {
              throw new APIError("FORBIDDEN", { code: "ACCOUNT_DISABLED", message: "Akun ini dinonaktifkan. Hubungi admin." })
            }
          },
          after: async (session) => {
            await db().update(schema.user).set({ lastSignInAt: session.createdAt }).where(eq(schema.user.id, session.userId))
          },
        },
      },
    },
    telemetry: { enabled: false },
    plugins: [nextCookies()],
  })
}

let instance: ReturnType<typeof create> | undefined

/** Created on first use, so `next build` runs without a database or secret. */
export function auth() {
  return (instance ??= create())
}
