/** A failure the user can act on. `message` is shown on screen, in Indonesian. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {}
  ) {
    super(message)
    this.name = "AppError"
  }
}

export const notFound = (what: string) => new AppError(404, "NOT_FOUND", `${what} tidak ditemukan.`)

/** The violated constraint when Postgres rejects a duplicate, else null. */
export function uniqueViolation(error: unknown): string | null {
  const cause = (error as { cause?: unknown })?.cause ?? error
  const { code, constraint_name } = (cause ?? {}) as { code?: string; constraint_name?: string }
  return code === "23505" ? (constraint_name ?? "") : null
}
