import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import type { Conn, Db, Tx } from "@/db";
import { apartments, blocks, condominiums, memberships, releases, roles, spots, userRoles } from "@/db/schema";
import { type Access, requireCan } from "./access";
import { audit } from "./audit";
import { DomainError } from "./errors";
import { notifyUser } from "./notifications";

/**
 * Escolha da vaga no primeiro acesso do morador. É única por apartamento: depois dela
 * (ou se a administração já tiver vinculado uma vaga), só a administração altera.
 */
// Visitante e PCD ficam de fora: a destinação delas é decisão da administração.
const selectable = and(eq(spots.active, true), eq(spots.kind, "resident"), isNull(spots.responsibleUserId), isNull(spots.apartmentId));

/** Apartamentos autorizados do morador que ainda não têm a vaga definida. */
export const pendingChoices = (db: Conn, userId: string) =>
  db.select({ apartmentId: apartments.id, number: apartments.number, block: blocks.name, condominiumId: condominiums.id, condominium: condominiums.name }).from(memberships)
    .innerJoin(apartments, eq(apartments.id, memberships.apartmentId)).innerJoin(blocks, eq(blocks.id, apartments.blockId)).innerJoin(condominiums, eq(condominiums.id, memberships.condominiumId))
    .where(and(
      eq(memberships.userId, userId), eq(memberships.status, "active"), eq(condominiums.active, true), isNull(apartments.spotChosenAt),
      sql`not exists (select 1 from ${spots} s where s.apartment_id = ${apartments.id} or (s.responsible_user_id = ${userId} and s.condominium_id = ${condominiums.id} and s.apartment_id is null))`,
      sql`exists (select 1 from ${spots} s where s.condominium_id = ${condominiums.id} and s.active and s.kind = 'resident')`,
    )).orderBy(memberships.createdAt);

/** Vagas para o mapa da escolha. Informa só se a vaga está livre para escolha, nunca de quem é. */
export const choiceSpots = (db: Conn, condominiumId: string) =>
  db.select({ id: spots.id, identifier: spots.identifier, floor: spots.floor, plan: spots.plan, location: spots.location, free: sql<boolean>`(${selectable})` }).from(spots)
    .where(eq(spots.condominiumId, condominiumId)).orderBy(spots.identifier);

export async function chooseSpot(db: Db, a: Access, i: { apartmentId: string; spotId: string | null }) {
  await db.transaction(async (tx) => {
    // A trava no apartamento serializa dois moradores da mesma unidade.
    const [apt] = await tx.select().from(apartments).where(eq(apartments.id, i.apartmentId)).for("update");
    const [member] = apt ? await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, a.user.id), eq(memberships.apartmentId, apt.id), eq(memberships.status, "active"))) : [];
    if (!apt || !member) throw new DomainError("Seu vínculo com este apartamento ainda não foi autorizado.");
    requireCan(a, "liberacoes.criar", apt.condominiumId);
    if (apt.spotChosenAt || (await tx.$count(spots, or(eq(spots.apartmentId, apt.id), and(eq(spots.condominiumId, apt.condominiumId), eq(spots.responsibleUserId, a.user.id), isNull(spots.apartmentId))))))
      throw new DomainError("A vaga deste apartamento já foi definida. Para alterar, fale com a administração.");

    let identifier: string | null = null;
    if (i.spotId) {
      // Condição repetida no UPDATE: se dois apartamentos disputarem a vaga, só um consegue.
      const [s] = await tx.update(spots).set({ apartmentId: apt.id, responsibleUserId: a.user.id })
        .where(and(eq(spots.id, i.spotId), eq(spots.condominiumId, apt.condominiumId), selectable)).returning();
      if (!s) throw new DomainError("Esta vaga não está mais disponível para escolha. Selecione outra ou fale com a administração.");
      identifier = s.identifier;
    }
    await tx.update(apartments).set({ spotChosenAt: sql`now()` }).where(eq(apartments.id, apt.id));
    await audit(tx, { actorId: a.user.id, condominiumId: apt.condominiumId, action: "escolher_vaga", resource: "apartamento", resourceId: apt.id, meta: { vaga: identifier ?? "sem vaga" } });

    const managers = await tx.selectDistinct({ id: userRoles.userId }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(or(and(eq(roles.key, "admin_condominio"), eq(userRoles.condominiumId, apt.condominiumId)), and(eq(roles.key, "superadmin"), isNull(userRoles.condominiumId))));
    for (const m of managers) await notifyUser(tx, m.id, {
      type: "vaga", title: identifier ? `Apto ${apt.number} escolheu a vaga ${identifier}` : `Apto ${apt.number} informou que não tem vaga`,
      body: "Confira. Se não estiver correto, altere no painel.", href: `/admin/vagas?c=${apt.condominiumId}`, dedupeKey: `escolha:${apt.id}:${m.id}:${Date.now()}`,
    });
  });
}

/** Administração devolve ao morador o direito de escolher, desfazendo o vínculo atual. */
export async function reopenChoice(db: Db, a: Access, apartmentId: string) {
  await db.transaction(async (tx) => {
    const [apt] = await tx.select().from(apartments).where(eq(apartments.id, apartmentId)).for("update");
    if (!apt) throw new DomainError("Apartamento não encontrado.");
    requireCan(a, "vagas.editar", apt.condominiumId);
    const open = await tx.select({ id: releases.id }).from(releases).innerJoin(spots, eq(spots.id, releases.spotId))
      .where(and(eq(spots.apartmentId, apartmentId), eq(releases.status, "active"), gt(releases.endsAt, sql`now()`))).limit(1);
    if (open.length) throw new DomainError("Há liberações abertas na vaga deste apartamento. Aguarde o término ou peça o cancelamento.");
    await tx.update(spots).set({ apartmentId: null, responsibleUserId: null }).where(eq(spots.apartmentId, apartmentId));
    await tx.update(apartments).set({ spotChosenAt: null }).where(eq(apartments.id, apartmentId));
    await audit(tx, { actorId: a.user.id, condominiumId: apt.condominiumId, action: "reabrir_escolha_vaga", resource: "apartamento", resourceId: apartmentId });
  });
}

/** Morador autorizado assume as vagas que a administração já havia ligado ao apartamento e estão sem responsável. */
export async function adoptApartmentSpots(tx: Tx, userId: string, apartmentId: string) {
  await tx.update(spots).set({ responsibleUserId: userId }).where(and(eq(spots.apartmentId, apartmentId), isNull(spots.responsibleUserId)));
}
