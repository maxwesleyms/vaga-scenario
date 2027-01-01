import { and, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import type { Conn, Db, Tx } from "@/db";
import { condominiums, consents, ratings, releases, reservations, spots } from "@/db/schema";
import { brandOf } from "@/lib/brand";
import { formatPeriod } from "@/lib/time";
import { type Access, can, requireCan } from "./access";
import { audit } from "./audit";
import { decrypt, encrypt, hashToken, mac, readRouteToken, reservationToken } from "./crypto";
import { DomainError, ForbiddenError, pgError } from "./errors";
import { holdsSpot, managesRelease, notifyManagers } from "./household";
import { notifyGuest, notifyUser } from "./notifications";

const TAKEN = "Esta vaga acabou de ser reservada por outra pessoa.";
const ONE_EACH = "Você já tem uma vaga reservada neste período. Cada pessoa pode usar uma vaga por vez; para trocar, cancele a outra reserva primeiro.";

/** Mesmo contato escrito de formas diferentes vira a mesma chave. */
const contactKey = (c: string) => (c.includes("@") ? c.trim().toLowerCase() : c.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, ""));

/**
 * Uma vaga por pessoa no mesmo período, em cada condomínio. A pessoa é reconhecida pela conta ou pelo contato
 * (visitante sem conta). A trava por pessoa impede que duas reservas simultâneas passem juntas.
 */
async function assertOneSpotEach(tx: Tx, r: { condominiumId: string; startsAt: Date; endsAt: Date }, contact: string, access?: Access | null) {
  const mine = new Set([contact, ...(access ? [access.user.email] : [])].map(contactKey));
  for (const k of [...mine, ...(access ? [access.user.id] : [])].map((v) => mac("one-spot-lock", `${r.condominiumId}:${v}`)).sort()) await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${k}, 0))`);
  const same = await tx.select({ userId: reservations.userId, contact: reservations.guestContact }).from(reservations)
    .where(and(eq(reservations.condominiumId, r.condominiumId), inArray(reservations.status, ["pending", "confirmed"]), lt(reservations.startsAt, r.endsAt), gt(reservations.endsAt, r.startsAt)));
  if (same.some((x) => (access && x.userId === access.user.id) || mine.has(contactKey(decrypt(x.contact) ?? "")))) throw new DomainError(ONE_EACH);
}

/** A vaga é do apartamento de quem abriu o convite? */
export const isOwnInvitation = async (db: Conn, token: string, userId: string) =>
  (await db.select({ id: releases.id }).from(releases).innerJoin(spots, eq(spots.id, releases.spotId)).where(and(eq(releases.tokenHash, hashToken(token)), or(eq(releases.createdBy, userId), holdsSpot(userId))))).length > 0;

/** Dados mínimos que a página pública pode exibir. Nada sobre o morador. */
export async function getInvitation(db: Conn, token: string) {
  const [row] = await db.select({ release: releases, spot: spots, condo: condominiums }).from(releases)
    .innerJoin(spots, eq(spots.id, releases.spotId)).innerJoin(condominiums, eq(condominiums.id, releases.condominiumId))
    .where(eq(releases.tokenHash, hashToken(token)));
  if (!row) return null;
  const { release: r, spot, condo } = row;
  const taken = await db.$count(reservations, and(eq(reservations.releaseId, r.id), inArray(reservations.status, ["pending", "confirmed"])));
  const state = r.status === "cancelled" || !spot.active || !condo.active ? "cancelled" as const
    : r.endsAt <= new Date() ? "expired" as const : taken ? "taken" as const : "open" as const;
  return {
    state, spot: spot.identifier, location: spot.location, condominium: condo.name, address: [condo.address, condo.city].filter(Boolean).join(", "),
    timezone: condo.timezone, startsAt: r.startsAt, endsAt: r.endsAt, notes: r.notes, rulesText: condo.rulesText, rulesVersion: condo.rulesVersion,
    requirePlate: condo.requirePlate, requiresApproval: condo.requiresApproval, plan: spot.plan, floor: spot.floor, brand: brandOf(condo),
  };
}

export type ReserveInput = {
  via: { token: string } | { releaseId: string; access: Access };
  access?: Access | null;
  name: string; contact: string; contactKind: "email" | "phone"; plate?: string; emailOptIn: boolean; rulesVersion: number;
};

export async function reserve(db: Db, i: ReserveInput) {
  const access = "access" in i.via ? i.via.access : i.access;
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.select({ release: releases, spot: spots, condo: condominiums }).from(releases)
        .innerJoin(spots, eq(spots.id, releases.spotId)).innerJoin(condominiums, eq(condominiums.id, releases.condominiumId))
        .where("token" in i.via ? eq(releases.tokenHash, hashToken(i.via.token)) : and(eq(releases.id, i.via.releaseId), eq(releases.visibility, "community")))
        .for("update", { of: releases });
      if (!row) throw new DomainError("Liberação não encontrada.");
      const { release: r, spot, condo } = row;
      if ("releaseId" in i.via) requireCan(i.via.access, "reservas.criar", condo.id);
      if (r.status !== "active" || !spot.active || !condo.active) throw new DomainError("Esta liberação foi cancelada.");
      if (r.endsAt <= new Date()) throw new DomainError("O período desta liberação já terminou.");
      const [own] = access ? await tx.select({ id: spots.id }).from(spots).where(and(eq(spots.id, spot.id), holdsSpot(access.user.id))) : [];
      if (own || access?.user.id === r.createdBy) throw new DomainError("Esta vaga é sua. Compartilhe o link com quem vai utilizá-la.");
      if (condo.rulesVersion !== i.rulesVersion) throw new DomainError("As regras do condomínio mudaram. Recarregue a página e leia novamente.");
      if (condo.requirePlate && !i.plate) throw new DomainError("Informe a placa do veículo.", { plate: "Obrigatória neste condomínio" });
      if (await tx.$count(reservations, and(eq(reservations.releaseId, r.id), inArray(reservations.status, ["pending", "confirmed"])))) throw new DomainError(TAKEN);
      await assertOneSpotEach(tx, r, i.contact, access);

      const id = crypto.randomUUID();
      const token = reservationToken(id);
      const status = condo.requiresApproval ? "pending" as const : "confirmed" as const;
      await tx.insert(reservations).values({
        id, condominiumId: condo.id, spotId: spot.id, releaseId: r.id, userId: access?.user.id, guestName: i.name,
        guestContact: encrypt(i.contact), contactKind: i.contactKind, plate: condo.requirePlate && i.plate ? encrypt(i.plate) : null,
        startsAt: r.startsAt, endsAt: r.endsAt, status, tokenHash: hashToken(token), emailOptIn: i.emailOptIn && i.contactKind === "email", rulesVersion: condo.rulesVersion,
      });
      await tx.insert(consents).values([
        { reservationId: id, userId: access?.user.id, kind: "rules", version: String(condo.rulesVersion), granted: true },
        { reservationId: id, userId: access?.user.id, kind: "email", version: "1", granted: i.emailOptIn && i.contactKind === "email" },
      ]);
      const period = formatPeriod(r.startsAt, r.endsAt, condo.timezone);
      await notifyManagers(tx, r.id, {
        type: "reservada", title: status === "pending" ? `Aprove o uso da vaga ${spot.identifier}` : `Vaga ${spot.identifier} reservada`,
        body: period, href: `/app/liberacoes/${r.id}`, dedupeKey: `reservada:${id}`,
      });
      await notifyGuest(tx, id, status === "pending"
        ? { type: "pendente", title: "Pedido enviado", body: "Avisaremos nesta página quando o morador responder.", dedupeKey: `pendente:${id}` }
        : { type: "confirmada", title: "Reserva confirmada", body: `Vaga ${spot.identifier}. ${period}`, dedupeKey: `confirmada:${id}` });
      await audit(tx, { actorId: access?.user.id, condominiumId: condo.id, action: "reservar", resource: "reserva", resourceId: id });
      return { id, token, status };
    });
  } catch (e) {
    if (pgError(e).code === "23P01") throw new DomainError(TAKEN);
    throw e;
  }
}

export async function getReservation(db: Conn, token: string) {
  const [row] = await db.select({ reservation: reservations, release: releases, spot: spots, condo: condominiums }).from(reservations)
    .innerJoin(releases, eq(releases.id, reservations.releaseId)).innerJoin(spots, eq(spots.id, reservations.spotId))
    .innerJoin(condominiums, eq(condominiums.id, reservations.condominiumId)).where(eq(reservations.tokenHash, hashToken(token)));
  return row ?? null;
}

/** Dados do link do trajeto: nada sobre quem reservou ou liberou. */
export async function getRoute(db: Conn, token: string) {
  const id = readRouteToken(token);
  if (!id) return null;
  const [row] = await db.select({ status: reservations.status, startsAt: reservations.startsAt, endsAt: reservations.endsAt, spot: spots, condo: condominiums }).from(reservations)
    .innerJoin(spots, eq(spots.id, reservations.spotId)).innerJoin(condominiums, eq(condominiums.id, reservations.condominiumId)).where(eq(reservations.id, id));
  if (!row) return null;
  const { spot, condo } = row;
  return {
    valid: row.status === "confirmed" && row.endsAt > new Date(), startsAt: row.startsAt, endsAt: row.endsAt, address: [condo.address, condo.city].filter(Boolean).join(", "),
    spot: { identifier: spot.identifier, plan: spot.plan, floor: spot.floor }, condo: { id: condo.id, name: condo.name, logoVersion: condo.logoVersion, timezone: condo.timezone },
  };
}

async function lockById(tx: Tx, id: string, userId?: string) {
  const [row] = await tx.select({ reservation: reservations, ownerId: releases.createdBy, spot: spots.identifier, manages: userId ? managesRelease(userId) : sql<boolean>`false` }).from(reservations)
    .innerJoin(releases, eq(releases.id, reservations.releaseId)).innerJoin(spots, eq(spots.id, reservations.spotId))
    .where(eq(reservations.id, id)).for("update", { of: reservations });
  if (!row) throw new DomainError("Reserva não encontrada.");
  return row;
}

export async function decideReservation(db: Db, access: Access, id: string, approve: boolean) {
  await db.transaction(async (tx) => {
    const { reservation: r, manages, spot } = await lockById(tx, id, access.user.id);
    if (!manages) throw new ForbiddenError();
    if (r.status !== "pending" || r.endsAt <= new Date()) throw new DomainError("Este pedido já foi respondido ou expirou.");
    await tx.update(reservations).set({ status: approve ? "confirmed" : "rejected" }).where(eq(reservations.id, id));
    await notifyGuest(tx, id, approve
      ? { type: "confirmada", title: "Reserva confirmada", body: `O morador aprovou o uso da vaga ${spot}.`, dedupeKey: `confirmada:${id}` }
      : { type: "recusada", title: "Pedido não aprovado", body: "O morador não aprovou esta utilização.", dedupeKey: `recusada:${id}` });
    await audit(tx, { actorId: access.user.id, condominiumId: r.condominiumId, action: approve ? "aprovar" : "recusar", resource: "reserva", resourceId: id });
  });
}

/** Quem pode cancelar: portador do link da reserva, conta que reservou, dono da liberação ou administração. */
export async function cancelReservation(db: Db, id: string, by: { token: string } | { access: Access }) {
  await db.transaction(async (tx) => {
    const { reservation: r, manages, spot } = await lockById(tx, id, "access" in by ? by.access.user.id : undefined);
    let guest = false;
    if ("token" in by) {
      if (r.tokenHash !== hashToken(by.token)) throw new ForbiddenError();
      guest = true;
    } else {
      guest = r.userId === by.access.user.id;
      if (!guest && !manages && !can(by.access, "reservas.cancelar", r.condominiumId)) throw new ForbiddenError();
    }
    if (!["pending", "confirmed"].includes(r.status) || r.endsAt <= new Date()) throw new DomainError("Esta reserva já foi encerrada.");
    await tx.update(reservations).set({ status: "cancelled" }).where(eq(reservations.id, id));
    await notifyManagers(tx, r.releaseId, {
      type: "cancelada", title: `Reserva da vaga ${spot} cancelada`, body: "A vaga voltou a ficar disponível no período liberado.",
      href: `/app/liberacoes/${r.releaseId}`, dedupeKey: `cancelada:o:${id}`,
    });
    await notifyGuest(tx, id, { type: "cancelada", title: "Reserva cancelada", body: guest ? "Você cancelou esta reserva." : "Esta reserva foi cancelada pelo condomínio ou morador.", dedupeKey: `cancelada:g:${id}` });
    await audit(tx, { actorId: "access" in by ? by.access.user.id : null, condominiumId: r.condominiumId, action: "cancelar", resource: "reserva", resourceId: id });
  });
}

/* ---------- Avaliações ---------- */

type Rater = { rater: "guest"; token: string } | { rater: "guest" | "owner"; access: Access };

async function raterReservation(tx: Tx, id: string, who: Rater) {
  const { reservation: r, ownerId, spot } = await lockById(tx, id);
  const allowed = "token" in who ? r.tokenHash === hashToken(who.token) : (who.rater === "owner" ? ownerId : r.userId) === who.access.user.id;
  if (!allowed) throw new ForbiddenError();
  if (!["confirmed", "completed"].includes(r.status) || r.endsAt > new Date()) throw new DomainError("A avaliação abre após o término da utilização.");
  return { r, ownerId, spot };
}

export async function submitRating(db: Db, id: string, who: Rater, score: number, comment: string) {
  try {
    await db.transaction(async (tx) => {
      const { r, ownerId, spot } = await raterReservation(tx, id, who);
      await tx.insert(ratings).values({ reservationId: id, condominiumId: r.condominiumId, rater: who.rater, score, comment });
      await tx.update(reservations).set(who.rater === "owner" ? { ownerRating: "done" } : { guestRating: "done" }).where(eq(reservations.id, id));
      if (who.rater === "guest")
        await notifyUser(tx, ownerId, { type: "avaliacao", title: `Nova avaliação da vaga ${spot}`, body: `Nota ${score} de 5`, href: "/app/avaliacoes", dedupeKey: `avaliacao:${id}` });
    });
  } catch (e) {
    if (pgError(e).code === "23505") throw new DomainError("Você já avaliou esta utilização.");
    throw e;
  }
}

export async function postponeRating(db: Db, id: string, who: Rater, state: "later" | "dismissed") {
  await db.transaction(async (tx) => {
    const { r } = await raterReservation(tx, id, who);
    const field = who.rater === "owner" ? "ownerRating" : "guestRating";
    if (r[field] !== "done") await tx.update(reservations).set({ [field]: state }).where(eq(reservations.id, id));
  });
}
