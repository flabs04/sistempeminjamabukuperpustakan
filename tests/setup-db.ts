import { migrate } from "drizzle-orm/postgres-js/migrator"
import { sql } from "drizzle-orm"

/** Integration tests run on their own database and wipe it, so the name must say so. */
export async function setup() {
  const url = process.env.TEST_DATABASE_URL
  if (!url) {
    throw new Error("TEST_DATABASE_URL is not set. Point it at an empty database whose name ends in _test.")
  }
  if (!new URL(url).pathname.endsWith("_test")) {
    throw new Error("TEST_DATABASE_URL must name a database that ends in _test: the tests erase it.")
  }
  process.env.DATABASE_URL = url
  const { db } = await import("@/server/db")
  await db().execute(sql`drop schema if exists drizzle cascade`)
  await db().execute(sql`drop schema public cascade`)
  await db().execute(sql`create schema public`)
  await migrate(db(), { migrationsFolder: "server/db/migrations" })
  await db().$client.end()
}
