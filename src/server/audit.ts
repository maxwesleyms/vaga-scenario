import type { Conn } from "@/db";
import { auditLogs } from "@/db/schema";

/** Nunca registrar senha, código, token, contato ou placa em `meta`. */
export async function audit(
  db: Conn,
  e: { actorId?: string | null; condominiumId?: string | null; action: string; resource: string; resourceId?: string; meta?: Record<string, unknown> },
) {
  await db.insert(auditLogs).values(e);
}
