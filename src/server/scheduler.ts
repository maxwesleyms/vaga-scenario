import { and, eq, gt, inArray, isNull, lt, lte, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { auditLogs, challenges, condominiums, lgpdRequests, notifications, rateLimits, releases, reservations, sessions, settings, spots } from "@/db/schema";
import { background } from "./background";
import { dispatchEmails, notifyGuest, notifyUser } from "./notifications";
import { getSettings } from "./settings";

/**
 * Rotina periódica idempotente: pode rodar a qualquer intervalo, em paralelo ou
 * atrasada. Cada aviso tem chave única, então nunca é duplicado.
 */
export async function tick(db: Db) {
  const now = new Date();
  const due = (where: ReturnType<typeof and>) =>
    db.select({ id: reservations.id, releaseId: reservations.releaseId, ownerId: releases.createdBy, spot: spots.identifier }).from(reservations)
      .innerJoin(releases, eq(releases.id, reservations.releaseId)).innerJoin(spots, eq(spots.id, reservations.spotId)).where(where).limit(500);
  const missing = (prefix: string) => sql`not exists (select 1 from ${notifications} n where n.dedupe_key = ${prefix} || ${reservations.id}::text)`;

  const soon = await due(and(eq(reservations.status, "confirmed"), gt(reservations.startsAt, now), lte(reservations.startsAt, new Date(now.getTime() + 3_600_000)), missing("inicio-proximo:")));
  for (const r of soon)
    await notifyGuest(db, r.id, { type: "inicio", title: "Sua utilização começa em breve", body: `Vaga ${r.spot}: falta menos de 1 hora para o início.`, dedupeKey: `inicio-proximo:${r.id}` });

  const started = await due(and(eq(reservations.status, "confirmed"), lte(reservations.startsAt, now), gt(reservations.endsAt, now), missing("iniciada:")));
  for (const r of started)
    await notifyUser(db, r.ownerId, { type: "inicio", title: `Utilização da vaga ${r.spot} iniciada`, href: `/app/liberacoes/${r.releaseId}`, dedupeKey: `iniciada:${r.id}` });

  const ended = await due(and(eq(reservations.status, "confirmed"), lte(reservations.endsAt, now)));
  for (const r of ended)
    await db.transaction(async (tx) => {
      const [ok] = await tx.update(reservations).set({ status: "completed", completedAt: sql`now()` })
        .where(and(eq(reservations.id, r.id), eq(reservations.status, "confirmed"))).returning({ id: reservations.id });
      if (!ok) return;
      await notifyGuest(tx, r.id, { type: "termino", title: "A liberação da vaga foi encerrada", body: `Vaga ${r.spot}. Conte como foi sua experiência.`, dedupeKey: `encerrada:g:${r.id}` });
      await notifyUser(tx, r.ownerId, { type: "termino", title: `Utilização da vaga ${r.spot} encerrada`, body: "Você já pode avaliar a experiência.", href: "/app/avaliacoes", dedupeKey: `encerrada:o:${r.id}` });
    });

  const lapsed = await db.update(reservations).set({ status: "cancelled" }).where(and(eq(reservations.status, "pending"), lte(reservations.endsAt, now))).returning({ id: reservations.id });

  // Retenção: remove dados pessoais do visitante após o prazo definido pelo condomínio.
  const anonymized = await db.update(reservations)
    .set({ guestName: "Visitante", guestContact: null, plate: null, emailOptIn: false, anonymizedAt: sql`now()` })
    .from(condominiums).where(and(
      eq(condominiums.id, reservations.condominiumId), isNull(reservations.anonymizedAt),
      lt(reservations.endsAt, sql`now() - make_interval(days => ${condominiums.retentionDays})`),
      inArray(reservations.status, ["completed", "cancelled", "rejected"]),
    )).returning({ id: reservations.id });

  await db.delete(challenges).where(lt(challenges.expiresAt, sql`now() - interval '1 day'`));
  await db.delete(sessions).where(lt(sessions.expiresAt, sql`now() - interval '7 days'`));
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, sql`now()`));
  await db.delete(notifications).where(lt(notifications.createdAt, sql`now() - interval '180 days'`));
  await db.delete(lgpdRequests).where(and(eq(lgpdRequests.status, "closed"), lt(lgpdRequests.closedAt, sql`now() - interval '5 years'`)));
  const days = Math.max(30, Number((await getSettings(db)).audit_retention_days) || 365);
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.audit_purge', 'on', true)`);
    await tx.delete(auditLogs).where(lt(auditLogs.createdAt, sql`now() - make_interval(days => ${days})`));
  });

  const emails = await dispatchEmails(db);
  return { avisosInicio: soon.length, iniciadas: started.length, encerradas: ended.length, pedidosExpirados: lapsed.length, anonimizadas: anonymized.length, emails };
}

/** Execução oportunista (no máx. 1 por minuto) enquanto houver tráfego; complementa o agendador externo. */
export async function maybeTick(db: Db) {
  const [won] = await db.insert(settings).values({ key: "last_tick", value: String(Date.now()) }).onConflictDoUpdate({
    target: settings.key, set: { value: String(Date.now()) }, setWhere: sql`${settings.value}::bigint < ${Date.now() - 60_000}`,
  }).returning();
  if (won) await background(() => tick(db));
}
