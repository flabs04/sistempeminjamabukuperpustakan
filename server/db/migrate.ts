import { migrate } from "drizzle-orm/postgres-js/migrator"

import { db } from "."

async function main() {
  await migrate(db(), { migrationsFolder: "server/db/migrations" })
  await db().$client.end()
  console.log("Migrations applied.")
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
