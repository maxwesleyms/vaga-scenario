import "server-only";
import { and, count, desc, eq, exists, gte, ilike, inArray, isNull, lt, or, type SQL, sql } from "drizzle-orm";
import { db } from "@/db";
import { apartments, auditLogs, blocks, condominiums, invites, memberships, ratings, reservations, roles, spotClaims, spots, userRoles, users } from "@/db/schema";
import { type Access, scope } from "./access";
import type { Permission } from "@/lib/permissions";

// Toda consulta administrativa passa por scope(): só os condomínios em que há a permissão.
export const PAGE = 50;
export const adminCondos = (a: Access, p: Permission) => db.select().from(condominiums).where(scope(a, p, condominiums.id)).orderBy(condominiums.name);

const n = async (table: typeof spots | typeof reservations | typeof memberships | typeof ratings | typeof spotClaims, where: SQL | undefined) => db.$count(table, where);

export async function dashboard(a: Access) {
  const p: Permission = "admin.acessar", now = sql`now()`;
  const live = inArray(reservations.status, ["pending", "confirmed"]);
  const [condos, residents, total, available, reserved, completed, [rate], pendingMembers, pendingClaims] = await Promise.all([
    db.$count(condominiums, scope(a, p, condominiums.id)),
    db.select({ v: sql<number>`count(distinct ${memberships.userId})::int` }).from(memberships).where(and(scope(a, p, memberships.condominiumId), eq(memberships.status, "active"))).then((r) => r[0]!.v),
    n(spots, scope(a, p, spots.condominiumId)),
    n(spots, and(scope(a, p, spots.condominiumId), eq(spots.active, true), sql`exists (select 1 from releases r where r.spot_id = ${spots.id} and r.status = 'active' and r.starts_at <= ${now} and r.ends_at > ${now}
      and not exists (select 1 from reservations x where x.release_id = r.id and x.status in ('pending','confirmed')))`)),
    db.select({ v: sql<number>`count(distinct ${reservations.spotId})::int` }).from(reservations).where(and(scope(a, p, reservations.condominiumId), live, sql`${reservations.endsAt} > ${now}`)).then((r) => r[0]!.v),
    n(reservations, and(scope(a, p, reservations.condominiumId), eq(reservations.status, "completed"))),
    db.select({ avg: sql<number | null>`avg(${ratings.score})::float`, count: count() }).from(ratings).where(scope(a, p, ratings.condominiumId)),
    n(memberships, and(scope(a, "usuarios.autorizar", memberships.condominiumId), eq(memberships.status, "pending"))),
    n(spotClaims, and(scope(a, "vagas.editar", spotClaims.condominiumId), eq(spotClaims.status, "pending"))),
  ]);
  return { condos, residents, total, available, reserved, completed, rate: rate!, pendingMembers, pendingClaims };
}

export async function listUsers(a: Access, q: string, page: number) {
  const p: Permission = "usuarios.ver";
  const visible = a.global.has(p) ? undefined : or(
    exists(db.select({ x: sql`1` }).from(memberships).where(and(eq(memberships.userId, users.id), scope(a, p, memberships.condominiumId)))),
    exists(db.select({ x: sql`1` }).from(userRoles).where(and(eq(userRoles.userId, users.id), scope(a, p, userRoles.condominiumId)))),
  );
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const rows = await db.select({ id: users.id, name: users.name, email: users.email, status: users.status, lastLoginAt: users.lastLoginAt }).from(users)
    .where(and(visible, sql`${users.status} <> 'anonymized'`, q ? or(ilike(users.name, like), ilike(users.email, like)) : undefined)).orderBy(users.name).limit(PAGE + 1).offset(page * PAGE);
  const ids = rows.map((r) => r.id);
  const [links, mem] = ids.length ? await Promise.all([
    db.select({ id: userRoles.id, userId: userRoles.userId, role: roles.name, key: roles.key, condo: condominiums.name }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId)).leftJoin(condominiums, eq(condominiums.id, userRoles.condominiumId))
      .where(and(inArray(userRoles.userId, ids), a.global.has(p) ? undefined : scope(a, p, userRoles.condominiumId))),
    memberRows(and(inArray(memberships.userId, ids), scope(a, p, memberships.condominiumId))),
  ]) : [[], []];
  return { more: rows.length > PAGE, rows: rows.slice(0, PAGE).map((u) => ({ ...u, roles: links.filter((l) => l.userId === u.id), units: mem.filter((m) => m.userId === u.id) })) };
}
const memberRows = (where: SQL | undefined) =>
  db.select({ id: memberships.id, userId: memberships.userId, status: memberships.status, name: users.name, email: users.email, number: apartments.number, block: blocks.name, condo: condominiums.name, at: memberships.createdAt })
    .from(memberships).innerJoin(users, eq(users.id, memberships.userId)).innerJoin(apartments, eq(apartments.id, memberships.apartmentId)).innerJoin(blocks, eq(blocks.id, apartments.blockId))
    .innerJoin(condominiums, eq(condominiums.id, memberships.condominiumId)).where(where).orderBy(memberships.createdAt).limit(500);
export const pendingMembers = (a: Access) => memberRows(and(scope(a, "usuarios.autorizar", memberships.condominiumId), eq(memberships.status, "pending")));

export const openInvites = (a: Access) =>
  db.select({ id: invites.id, name: invites.name, email: invites.email, role: roles.name, condo: condominiums.name, expiresAt: invites.expiresAt, expired: sql<boolean>`${invites.expiresAt} < now()` }).from(invites)
    .innerJoin(roles, eq(roles.id, invites.roleId)).leftJoin(condominiums, eq(condominiums.id, invites.condominiumId))
    .where(and(isNull(invites.usedAt), isNull(invites.revokedAt), scope(a, "usuarios.convidar", invites.condominiumId))).orderBy(desc(invites.createdAt)).limit(100);

export const pendingClaims = (a: Access) =>
  db.select({ id: spotClaims.id, spot: spots.identifier, user: users.name, condo: condominiums.name, currentId: spots.responsibleUserId }).from(spotClaims).innerJoin(spots, eq(spots.id, spotClaims.spotId)).innerJoin(users, eq(users.id, spotClaims.userId))
    .innerJoin(condominiums, eq(condominiums.id, spotClaims.condominiumId)).where(and(eq(spotClaims.status, "pending"), scope(a, "vagas.editar", spotClaims.condominiumId))).limit(100);

export const listReservations = (a: Access, status: string, page: number) =>
  db.select({ r: reservations, spot: spots.identifier, condo: condominiums.name, timezone: condominiums.timezone }).from(reservations).innerJoin(spots, eq(spots.id, reservations.spotId)).innerJoin(condominiums, eq(condominiums.id, reservations.condominiumId))
    .where(and(scope(a, "reservas.ver", reservations.condominiumId), ["pending", "confirmed", "completed", "cancelled", "rejected"].includes(status) ? eq(reservations.status, status as "pending") : undefined))
    .orderBy(desc(reservations.startsAt)).limit(PAGE + 1).offset(page * PAGE);

/** Avaliações sem identificar o autor: apenas se foi quem usou ou quem cedeu a vaga. */
export async function ratingsOverview(a: Access) {
  const where = scope(a, "avaliacoes.ver", ratings.condominiumId);
  const [dist, rows] = await Promise.all([
    db.select({ score: ratings.score, n: count() }).from(ratings).where(where).groupBy(ratings.score),
    db.select({ id: ratings.id, score: ratings.score, comment: ratings.comment, rater: ratings.rater, hidden: ratings.hidden, at: ratings.createdAt, condo: condominiums.name }).from(ratings)
      .innerJoin(condominiums, eq(condominiums.id, ratings.condominiumId)).where(and(where, sql`${ratings.comment} <> ''`)).orderBy(desc(ratings.createdAt)).limit(100),
  ]);
  return { dist, rows };
}

export function report(a: Access, from: Date, to: Date) {
  return db.select({
    condo: condominiums.name, spot: spots.identifier, total: count(), completed: sql<number>`count(*) filter (where ${reservations.status} = 'completed')::int`,
    cancelled: sql<number>`count(*) filter (where ${reservations.status} in ('cancelled','rejected'))::int`,
    hours: sql<number>`coalesce(sum(extract(epoch from ${reservations.endsAt} - ${reservations.startsAt}) / 3600) filter (where ${reservations.status} = 'completed'), 0)::float`,
    rating: sql<number | null>`avg((select avg(g.score) from ratings g where g.reservation_id = ${reservations.id} and g.rater = 'guest'))::float`,
  }).from(reservations).innerJoin(spots, eq(spots.id, reservations.spotId)).innerJoin(condominiums, eq(condominiums.id, reservations.condominiumId))
    .where(and(scope(a, "relatorios.ver", reservations.condominiumId), gte(reservations.startsAt, from), lt(reservations.startsAt, to))).groupBy(condominiums.name, spots.identifier).orderBy(condominiums.name, desc(count()), spots.identifier);
}

export const listAudit = (a: Access, page: number) =>
  db.select({ log: auditLogs, actor: users.name, condo: condominiums.name }).from(auditLogs).leftJoin(users, eq(users.id, auditLogs.actorId)).leftJoin(condominiums, eq(condominiums.id, auditLogs.condominiumId))
    .where(scope(a, "auditoria.ver", auditLogs.condominiumId)).orderBy(desc(auditLogs.createdAt)).limit(PAGE + 1).offset(page * PAGE);
