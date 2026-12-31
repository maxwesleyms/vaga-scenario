import { sql } from "drizzle-orm";
import type { Conn } from "@/db";
import { rateLimits } from "@/db/schema";
import { mac } from "./crypto";
import { DomainError } from "./errors";

/** Janela fixa no banco: vale para todas as instâncias serverless. A chave é ofuscada (IP/e-mail). */
export async function rateLimit(db: Conn, scope: string, subject: string, max: number, windowSec: number) {
  const key = `${scope}:${mac("rate-limit", subject)}`;
  const reset = sql`now() + make_interval(secs => ${windowSec})`;
  const [row] = await db.insert(rateLimits).values({ key, count: 1, resetAt: reset as never }).onConflictDoUpdate({
    target: rateLimits.key,
    set: {
      count: sql`case when ${rateLimits.resetAt} < now() then 1 else ${rateLimits.count} + 1 end`,
      resetAt: sql`case when ${rateLimits.resetAt} < now() then ${reset} else ${rateLimits.resetAt} end`,
    },
  }).returning();
  if (row!.count > max) throw new DomainError("Muitas tentativas. Aguarde alguns minutos e tente novamente.");
}
