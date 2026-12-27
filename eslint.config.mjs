import { defineConfig, globalIgnores } from "eslint/config"
import nextVitals from "eslint-config-next/core-web-vitals"
import nextTs from "eslint-config-next/typescript"

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // shadcn/ui components stay exactly as the CLI installs them.
    files: ["components/ui/**", "hooks/use-mobile.ts"],
    rules: { "react-hooks/set-state-in-effect": "off" },
  },
  {
    // Screens reach the server only through the API; server code would leak into the browser bundle.
    files: ["features/**", "components/**", "lib/**", "config/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ group: ["@/server/*"], message: "Import server/ only from app/, server/ and worker/." }] }],
    },
  },
  {
    // The Dashboard Kit stays independent of the screens built on it.
    files: ["kit/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { regex: "^@/(?!components/ui/[a-z-]+$|lib/utils$|lib/clock$)", message: "kit/ may import only kit/, packages, @/components/ui, @/lib/utils and @/lib/clock." },
            { regex: "^\\.\\./\\.\\.(/|$)", message: "kit/ may not import outside kit/ by a relative path either." },
          ],
        },
      ],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", ".agents/**", ".claude/**", "_bmad/**"]),
])

export default eslintConfig
