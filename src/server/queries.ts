import "server-only";
import { and, asc, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { apartments, blocks, condominiums, memberships, notifications, onboarding, ratings, releases, reservations, spots, users } from "@/db/schema";
import type { MapSpot } from "@/lib/plan";
import { spotStatus } from "@/lib/status";
import type { Access } from "./access";
import { holdsSpot, housemates, managesRelease } from "./household";

/** Mapa com estados: não inclui nome, contato nem quem reservou. */
export async function garageMap(condominiumId: string, userId?: string): Promise<MapSpot[]> {
  const now = new Date();
  const [list, rel, res, own] = await Promise.all([
    db.select().from(spots).where(eq(spots.condominiumId, condominiumId)).orderBy(asc(spots.identifier)),
    db.select().from(releases).where(and(eq(releases.condominiumId, condominiumId), eq(releases.status, "active"), gt(releases.endsAt, now))),
    db.select().from(reservations).where(and(eq(reservations.condominiumId, condominiumId), inArray(reservations.status, ["pending", "confirmed"]), gt(reservations.endsAt, now))),
    userId ? db.select({ id: spots.id }).from(spots).where(and(eq(spots.condominiumId, condominiumId), holdsSpot(userId))) : [],
  ]);
  const mine = new Set(own.map((s) => s.id));
  return list.map((s) => ({
    id: s.id, identifier: s.identifier, floor: s.floor, plan: s.plan, mine: mine.has(s.id),
    status: spotStatus(s.active, rel.filter((r) => r.spotId === s.id), res.filter((r) => r.spotId === s.id), now),
  }));
}

export const myCondominiums = async (a: Access) =>
  a.byCondo.size ? db.select().from(condominiums).where(and(inArray(condominiums.id, [...a.byCondo.keys()]), eq(condominiums.active, true))).orderBy(condominiums.name) : [];

export const myUnits = (userId: string) =>
  db.select({ id: memberships.id, status: memberships.status, condominium: condominiums.name, block: blocks.name, number: apartments.number }).from(memberships)
    .innerJoin(condominiums, eq(condominiums.id, memberships.condominiumId)).innerJoin(apartments, eq(apartments.id, memberships.apartmentId)).innerJoin(blocks, eq(blocks.id, apartments.blockId))
    .where(eq(memberships.userId, userId));

/** Somente nomes de condomínios e blocos ativos: necessário para o formulário de cadastro. */
export async function signupOptions() {
  const rows = await db.select({ id: condominiums.id, name: condominiums.name, logoVersion: condominiums.logoVersion, blockId: blocks.id, block: blocks.name }).from(condominiums)
    .innerJoin(blocks, eq(blocks.condominiumId, condominiums.id)).where(eq(condominiums.active, true)).orderBy(condominiums.name, blocks.name);
  const out = new Map<string, { id: string; name: string; logoVersion: string | null; blocks: { id: string; name: string }[] }>();
  for (const r of rows) {
    if (!out.has(r.id)) out.set(r.id, { id: r.id, name: r.name, logoVersion: r.logoVersion, blocks: [] });
    out.get(r.id)!.blocks.push({ id: r.blockId, name: r.block });
  }
  return [...out.values()];
}

const releaseColumns = { release: releases, spot: spots.identifier, location: spots.location, condominium: condominiums.name, timezone: condominiums.timezone };
export const myReleases = (userId: string, open: boolean) => {
  const isOpen = and(eq(releases.status, "active"), gt(releases.endsAt, sql`now()`));
  return db.select({ ...releaseColumns, reservation: reservations, by: sql<string | null>`case when ${releases.createdBy} <> ${userId} then ${users.name} end` }).from(releases).innerJoin(users, eq(users.id, releases.createdBy))
    .innerJoin(spots, eq(spots.id, releases.spotId)).innerJoin(condominiums, eq(condominiums.id, releases.condominiumId))
    .leftJoin(reservations, and(eq(reservations.releaseId, releases.id), inArray(reservations.status, ["pending", "confirmed", "completed"])))
    .where(and(managesRelease(userId), open ? isOpen : sql`not (${isOpen})`)).orderBy(open ? asc(releases.startsAt) : desc(releases.startsAt)).limit(100);
};

/** Liberações abertas à comunidade, só nos condomínios do morador, sem reserva e que não são dele. */
export async function communityReleases(a: Access) {
  const ids = [...a.byCondo].filter(([, p]) => p.has("reservas.criar")).map(([id]) => id);
  if (!ids.length) return [];
  return db.select({ ...releaseColumns, condo: condominiums, plan: spots.plan, floor: spots.floor,
    /** Já tenho uma vaga neste período (limite de uma por pessoa; quem decide é `reserve`). */
    busy: sql<boolean>`exists (select 1 from reservations mine where mine.user_id = ${a.user.id} and mine.condominium_id = ${releases.condominiumId} and mine.status in ('pending', 'confirmed') and mine.starts_at < ${releases.endsAt} and mine.ends_at > ${releases.startsAt})`,
  }).from(releases)
    .innerJoin(spots, eq(spots.id, releases.spotId)).innerJoin(condominiums, eq(condominiums.id, releases.condominiumId))
    .leftJoin(reservations, and(eq(reservations.releaseId, releases.id), inArray(reservations.status, ["pending", "confirmed"])))
    .where(and(inArray(releases.condominiumId, ids), eq(releases.visibility, "community"), eq(releases.status, "active"), eq(spots.active, true), eq(condominiums.active, true),
      gt(releases.endsAt, sql`now()`), isNull(reservations.id), sql`${releases.createdBy} <> ${a.user.id}`, sql`not coalesce(${holdsSpot(a.user.id)}, false)`)).orderBy(asc(releases.startsAt)).limit(100);
}

export const myReservations = (userId: string) =>
  db.select({ reservation: reservations, spot: spots.identifier, location: spots.location, condominium: condominiums.name, timezone: condominiums.timezone }).from(reservations)
    .innerJoin(spots, eq(spots.id, reservations.spotId)).innerJoin(condominiums, eq(condominiums.id, reservations.condominiumId))
    .where(eq(reservations.userId, userId)).orderBy(desc(reservations.startsAt)).limit(100);

export const mySpots = (userId: string) =>
  db.select({ spot: spots, condo: condominiums, unit: { number: apartments.number, block: blocks.name } }).from(spots).innerJoin(condominiums, eq(condominiums.id, spots.condominiumId))
    .leftJoin(apartments, eq(apartments.id, spots.apartmentId)).leftJoin(blocks, eq(blocks.id, apartments.blockId)).where(holdsSpot(userId)).orderBy(spots.identifier);

/** Com quem o morador divide as vagas do apartamento e o que essas pessoas liberaram. */
export async function sharedSpots(userId: string) {
  const mine = await mySpots(userId), people = await housemates(db, [...new Set(mine.flatMap(({ spot }) => spot.apartmentId ?? []))]);
  const others = mine.length ? await db.select({ id: releases.id, spotId: releases.spotId, by: users.name, startsAt: releases.startsAt, endsAt: releases.endsAt }).from(releases).innerJoin(users, eq(users.id, releases.createdBy))
    .where(and(inArray(releases.spotId, mine.map((m) => m.spot.id)), eq(releases.status, "active"), gt(releases.endsAt, sql`now()`), sql`${releases.createdBy} <> ${userId}`)).orderBy(asc(releases.startsAt)) : [];
  return mine.map((m) => ({ ...m, mates: people.filter((p) => p.apartmentId === m.spot.apartmentId && p.id !== userId).map((p) => p.name), releases: others.filter((r) => r.spotId === m.spot.id) }));
}

/** Avaliações recebidas: sem identificar quem escreveu. */
export const receivedRatings = (userId: string) =>
  db.select({ id: ratings.id, score: ratings.score, comment: ratings.comment, at: ratings.createdAt, spot: spots.identifier }).from(ratings)
    .innerJoin(reservations, eq(reservations.id, ratings.reservationId)).innerJoin(releases, eq(releases.id, reservations.releaseId)).innerJoin(spots, eq(spots.id, reservations.spotId))
    .where(and(eq(releases.createdBy, userId), eq(ratings.rater, "guest"), eq(ratings.hidden, false))).orderBy(desc(ratings.createdAt)).limit(100);

/** Utilizações encerradas que o usuário ainda pode avaliar, como dono da vaga ou como quem a utilizou. */
export async function pendingRatings(userId: string) {
  const rows = await db.select({ r: reservations, owner: releases.createdBy, spot: spots.identifier, timezone: condominiums.timezone }).from(reservations)
    .innerJoin(releases, eq(releases.id, reservations.releaseId)).innerJoin(spots, eq(spots.id, reservations.spotId)).innerJoin(condominiums, eq(condominiums.id, reservations.condominiumId))
    .where(and(inArray(reservations.status, ["confirmed", "completed"]), sql`${reservations.endsAt} <= now()`,
      or(and(eq(releases.createdBy, userId), inArray(reservations.ownerRating, ["open", "later"])), and(eq(reservations.userId, userId), inArray(reservations.guestRating, ["open", "later"])))))
    .orderBy(desc(reservations.endsAt)).limit(20);
  return rows.map(({ r, owner, spot, timezone }) => {
    const rater = owner === userId ? "owner" as const : "guest" as const;
    return { id: r.id, rater, state: rater === "owner" ? r.ownerRating : r.guestRating, spot, startsAt: r.startsAt, endsAt: r.endsAt, timezone };
  });
}

export const unreadCount = (userId: string) => db.$count(notifications, and(eq(notifications.userId, userId), isNull(notifications.readAt)));
export const tutorialDone = async (userId: string, profile: string) =>
  (await db.$count(onboarding, and(eq(onboarding.userId, userId), eq(onboarding.profile, profile)))) > 0;

export const residentsOf = (condominiumId: string) =>
  db.selectDistinct({ id: users.id, name: users.name }).from(memberships).innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.condominiumId, condominiumId), eq(memberships.status, "active"), eq(users.status, "active"))).orderBy(users.name);
