import type { Database, Transaction } from "../db"
import { auditLog } from "../db/schema"

/** Records who did what. Call it inside the transaction it describes; never put secrets in `data`. */
export async function audit(tx: Database | Transaction, entry: { userId: string | null; action: string; entity: string; entityId: string; data?: unknown }) {
  await tx.insert(auditLog).values(entry)
}
