import { and, eq, inArray, ne, sql } from "drizzle-orm";
import type { Conn, Tx } from "@/db";
import { memberships, releases, spots, users } from "@/db/schema";
import { notifyUser } from "./notifications";

/**
 * Quem tem direito sobre a vaga: o responsável e todos os moradores autorizados do mesmo apartamento.
 * Única regra de compartilhamento do sistema; usar sempre esta, nunca comparar só o responsável.
 */
export const holdsSpot = (userId: string) => sql<boolean>`(${spots.responsibleUserId} = ${userId} or exists (select 1 from ${memberships} hm
  where hm.apartment_id = ${spots.apartmentId} and hm.user_id = ${userId} and hm.status = 'active'))`;

/** Moradores autorizados de cada apartamento, do mais antigo ao mais novo. */
export const housemates = async (db: Conn, apartmentIds: string[]) =>
  apartmentIds.length ? db.select({ apartmentId: memberships.apartmentId, id: users.id, name: users.name }).from(memberships).innerJoin(users, eq(users.id, memberships.userId))
    .where(and(inArray(memberships.apartmentId, apartmentIds), eq(memberships.status, "active"), eq(users.status, "active"))).orderBy(memberships.createdAt) : [];

/** Os outros moradores do apartamento, para avisar do que foi feito na vaga em comum. */
export const otherHousemates = async (db: Conn, apartmentId: string | null, userId: string) =>
  apartmentId ? (await housemates(db, [apartmentId])).filter((m) => m.id !== userId) : [];

/** Ao sair da unidade, a responsabilidade passa ao morador autorizado mais antigo que ficou (ou a ninguém). */
export async function handOverSpots(tx: Tx, userId: string, apartmentId: string) {
  const [next] = await tx.select({ id: users.id }).from(memberships).innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.apartmentId, apartmentId), ne(memberships.userId, userId), eq(memberships.status, "active"), eq(users.status, "active"))).orderBy(memberships.createdAt).limit(1);
  await tx.update(spots).set({ responsibleUserId: next?.id ?? null }).where(and(eq(spots.apartmentId, apartmentId), eq(spots.responsibleUserId, userId)));
}

/**
 * Quem administra uma liberação: quem criou e quem divide com essa pessoa o apartamento da vaga.
 * Não basta ter a vaga hoje: novos ocupantes não veem contatos de liberações feitas por outra família.
 * A consulta precisa incluir `releases` e `spots`.
 */
export const managesRelease = (userId: string) => sql<boolean>`(${releases.createdBy} = ${userId} or exists (select 1 from ${memberships} me
  join ${memberships} who on who.apartment_id = me.apartment_id where me.apartment_id = ${spots.apartmentId}
  and me.user_id = ${userId} and me.status = 'active' and who.user_id = ${releases.createdBy} and who.status = 'active'))`;

/** Avisa quem criou a liberação e os demais moradores do apartamento, menos quem fez a ação. */
export async function notifyManagers(tx: Tx, releaseId: string, n: Parameters<typeof notifyUser>[2], except?: string) {
  const [r] = await tx.select({ by: releases.createdBy, apartmentId: spots.apartmentId }).from(releases).innerJoin(spots, eq(spots.id, releases.spotId)).where(eq(releases.id, releaseId));
  const home = r!.apartmentId ? (await housemates(tx, [r!.apartmentId])).map((m) => m.id) : [];
  for (const id of new Set([r!.by, ...(home.includes(r!.by) ? home : [])])) if (id !== except) await notifyUser(tx, id, { ...n, dedupeKey: `${n.dedupeKey}:${id}` });
}
