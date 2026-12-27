import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"

import * as schema from "./schema"

function connect() {
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.")
  }
  return drizzle(postgres(url), { schema })
}

export type Database = ReturnType<typeof connect>
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0]

// `next dev` reloads modules; reuse the pool instead of opening a new one each time.
const cache = globalThis as { __db?: Database }

/** Connects on first use, so `next build` runs without a database. */
export function db(): Database {
  return (cache.__db ??= connect())
}
