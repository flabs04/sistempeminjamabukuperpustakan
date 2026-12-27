import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { defineConfig } from "vitest/config"

if (existsSync(".env")) {
  process.loadEnvFile()
}

const alias = {
  "@": fileURLToPath(new URL("./", import.meta.url)).replace(/\/$/, ""),
  // Next resolves this marker itself; outside Next it only throws.
  "server-only": fileURLToPath(new URL("./tests/empty.ts", import.meta.url)),
}
const exclude = ["node_modules/**", ".next/**", ".claude/**", ".agents/**", "_bmad/**"]

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["**/*.test.ts"], exclude: [...exclude, "tests/**"] } },
      {
        resolve: { alias },
        test: {
          name: "integration",
          include: ["tests/**/*.test.ts"],
          globalSetup: "./tests/setup-db.ts",
          setupFiles: "./tests/mocks.ts",
          fileParallelism: false,
          env: {
            DATABASE_URL: process.env.TEST_DATABASE_URL ?? "",
            BETTER_AUTH_URL: "http://localhost:3000",
            BETTER_AUTH_SECRET: "test-only-secret-test-only-secret-0000",
          },
        },
      },
    ],
  },
})
