import { and, eq, gt, inArray, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db";
import { condominiums, releases, reservations, spots } from "@/db/schema";
import { formatPeriod, toLocalInputs } from "@/lib/time";
import { type Access, requireCan } from "./access";
import { audit } from "./audit";
import { hashToken, releaseToken } from "./crypto";
import { DomainError, pgError } from "./errors";
import { holdsSpot, otherHousemates } from "./household";
import { notifyGuest, notifyUser } from "./notifications";

type Condo = typeof condominiums.$inferSelect;

export function assertPeriod(c: Condo, start: Date, end: Date, now = new Date()) {
  if (end <= start) throw new DomainError("O término precisa ser depois do início.", { endTime: "Deve ser depois do início" });
  if (start.getTime() < now.getTime() - 5 * 60_000) throw new DomainError("O início não pode estar no passado.", { startTime: "Horário já passou" });
  if (end.getTime() - start.getTime() > c.maxDurationHours * 3_600_000)
    throw new DomainError(`Este condomínio permite liberações de até ${c.maxDurationHours} horas.`, { endDate: "Período acima do limite" });
  for (const [field, d] of [["startTime", start], ["endTime", end]] as const) {
    const { time } = toLocalInputs(d, c.timezone);
    if (time < c.allowedFrom || time > c.allowedTo)
      throw new DomainError(`Entradas e saídas são permitidas das ${c.allowedFrom} às ${c.allowedTo}.`, { [field]: "Fora do horário permitido" });
  }
}

export async function createRelease(
  db: Db, access: Access, i: { spotId: string; start: Date; end: Date; visibility: "link" | "community"; notes: string },
) {
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.select({ spot: spots, condo: condominiums, holds: holdsSpot(access.user.id) }).from(spots)
        .innerJoin(condominiums, eq(condominiums.id, spots.condominiumId)).where(eq(spots.id, i.spotId)).for("update", { of: spots });
      if (!row || !row.holds) throw new DomainError("Esta vaga não é do seu apartamento.");
      const { spot, condo } = row;
      requireCan(access, "liberacoes.criar", condo.id);
      if (!condo.active || !spot.active) throw new DomainError("Esta vaga está inativa.");
      if (i.visibility === "community" && !condo.allowCommunity) throw new DomainError("Este condomínio permite apenas compartilhamento por link.");
      assertPeriod(condo, i.start, i.end);
      // Serializa por morador para que o limite não seja ultrapassado em paralelo.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${access.user.id + condo.id}))`);
      const open = await tx.$count(releases, and(eq(releases.createdBy, access.user.id), eq(releases.condominiumId, condo.id), eq(releases.status, "active"), gt(releases.endsAt, sql`now()`)));
      if (open >= condo.maxActiveReleases) throw new DomainError(`Você atingiu o limite de ${condo.maxActiveReleases} liberações abertas neste condomínio.`);
      const id = crypto.randomUUID();
      const [rel] = await tx.insert(releases).values({
        id, condominiumId: condo.id, spotId: spot.id, createdBy: access.user.id, startsAt: i.start, endsAt: i.end,
        visibility: i.visibility, notes: i.notes, tokenHash: hashToken(releaseToken(id, 1)),
      }).returning();
      await audit(tx, { actorId: access.user.id, condominiumId: condo.id, action: "liberar", resource: "vaga", resourceId: spot.id });
      await notifyUser(tx, access.user.id, {
        type: "liberada", title: `Vaga ${spot.identifier} liberada`, body: formatPeriod(i.start, i.end, condo.timezone),
        href: `/app/liberacoes/${id}`, dedupeKey: `liberada:${id}`,
      });
      for (const m of await otherHousemates(tx, spot.apartmentId, access.user.id)) await notifyUser(tx, m.id, {
        type: "liberada", title: `${access.user.name} liberou a vaga ${spot.identifier}`, body: formatPeriod(i.start, i.end, condo.timezone), href: "/app/vagas", dedupeKey: `liberada:${id}:${m.id}`,
      });
      return rel!;
    });
  } catch (e) {
    if (pgError(e).code === "23P01") throw new DomainError("Esta vaga já tem uma liberação nesse período.", { startDate: "Conflito de período" });
    throw e;
  }
}

async function ownRelease(tx: Tx, access: Access, id: string) {
  const [r] = await tx.select().from(releases).where(and(eq(releases.id, id), eq(releases.createdBy, access.user.id))).for("update");
  if (!r) throw new DomainError("Liberação não encontrada.");
  return r;
}

export async function cancelRelease(db: Db, access: Access, id: string) {
  await db.transaction(async (tx) => {
    const r = await ownRelease(tx, access, id);
    if (r.status !== "active" || r.endsAt <= new Date()) throw new DomainError("Esta liberação já foi encerrada.");
    await tx.update(releases).set({ status: "cancelled", cancelledAt: sql`now()` }).where(eq(releases.id, id));
    const gone = await tx.update(reservations).set({ status: "cancelled" })
      .where(and(eq(reservations.releaseId, id), inArray(reservations.status, ["pending", "confirmed"]))).returning();
    for (const g of gone)
      await notifyGuest(tx, g.id, { type: "cancelada", title: "Sua reserva foi cancelada", body: "O morador cancelou a liberação da vaga.", dedupeKey: `cancelada:g:${g.id}` });
    const [spot] = await tx.select().from(spots).where(eq(spots.id, r.spotId));
    for (const m of await otherHousemates(tx, spot!.apartmentId, access.user.id)) await notifyUser(tx, m.id, {
      type: "cancelada", title: `${access.user.name} cancelou a liberação da vaga ${spot!.identifier}`, body: "A vaga voltou a ser do apartamento nesse período.", href: "/app/vagas", dedupeKey: `liberacao-cancelada:${id}:${m.id}`,
    });
    await audit(tx, { actorId: access.user.id, condominiumId: r.condominiumId, action: "cancelar", resource: "liberacao", resourceId: id });
  });
}

/** Troca o token: o link anterior deixa de funcionar imediatamente. */
export async function rotateLink(db: Db, access: Access, id: string) {
  await db.transaction(async (tx) => {
    const r = await ownRelease(tx, access, id);
    if (r.status !== "active" || r.endsAt <= new Date()) throw new DomainError("Esta liberação já foi encerrada.");
    const v = r.linkVersion + 1;
    await tx.update(releases).set({ linkVersion: v, tokenHash: hashToken(releaseToken(id, v)) }).where(eq(releases.id, id));
    await audit(tx, { actorId: access.user.id, condominiumId: r.condominiumId, action: "renovar_link", resource: "liberacao", resourceId: id });
  });
}
