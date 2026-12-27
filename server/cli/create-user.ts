import { parseArgs } from "node:util"

import { createUserSchema } from "@/lib/schemas/users"

import { db } from "../db"
import { createUser } from "../services/users"

/**
 * Creates a staff account; the first admin has to come from here:
 *   USER_PASSWORD=... pnpm user:create --name "Nama" --email admin@example.com --role admin
 * The password comes from the environment so it stays out of the process list.
 */
async function main() {
  const { values } = parseArgs({ options: { name: { type: "string" }, email: { type: "string" }, role: { type: "string", default: "admin" } } })
  const input = createUserSchema.safeParse({ ...values, password: process.env.USER_PASSWORD ?? "" })
  if (!input.success) {
    for (const issue of input.error.issues) {
      console.error(`${issue.path.join(".")}: ${issue.message}`)
    }
    process.exit(1)
  }
  const created = await createUser(input.data, null)
  await db().$client.end()
  console.log(`Created ${created.role} ${created.email}`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
