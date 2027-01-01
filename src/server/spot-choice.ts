import { and, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import type { Conn, Db, Tx } from "@/db";
import { apartments, blocks, condominiums, memberships, releases, roles, spots, userRoles } from "@/db/schema";
import { type Access, requireCan } from "./access";
import { audit } from "./audit";
import { DomainError } from "./errors";
import { otherHousemates } from "./household";
import { notifyUser } from "./notifications";

/**
 * Escolha da vaga no primeiro acesso do morador. A administração define quantas
 * vagas cada apartamento tem; o morador escolhe todas de uma vez e, depois, só ela altera.
 */
// Visitante e PCD ficam de fora: a destinação delas é decisão da administração.
const selectable = and(eq(spots.active, true), eq(spots.kind, "resident"), isNull(spots.responsibleUserId), isNull(spots.apartmentId));

/** Vagas a que o apartamento tem direito: o número próprio dele ou o padrão do condomínio. */
const quota = sql<number>`coalesce(${apartments.spotCount}, ${condominiums.spotsPerApartment})::int`;
/** Já ligadas ao apartamento, ou ao morador sem indicação de apartamento (vínculos antigos). */
const linked = (userId: string) => sql<number>`(select count(*) from ${spots} s where s.condominium_id = ${condominiums.id}
  and (s.apartment_id = ${apartments.id} or (s.responsible_user_id = ${userId} and s.apartment_id is null)))::int`;

/** Apartamentos autorizados do morador que ainda têm vagas a escolher. */
export const pendingChoices = (db: Conn, userId: string) =>
  db.select({ apartmentId: apartments.id, number: apartments.number, block: blocks.name, condominiumId: condominiums.id, condominium: condominiums.name, total: quota, linked: linked(userId) }).from(memberships)
    .innerJoin(apartments, eq(apartments.id, memberships.apartmentId)).innerJoin(blocks, eq(blocks.id, apartments.blockId)).innerJoin(condominiums, eq(condominiums.id, memberships.condominiumId))
    .where(and(
      eq(memberships.userId, userId), eq(memberships.status, "active"), eq(condominiums.active, true),
      sql`${quota} > coalesce(${apartments.spotChosenCount}, 0)`, sql`${quota} > ${linked(userId)}`,
      sql`exists (select 1 from ${spots} s where s.condominium_id = ${condominiums.id} and s.active and s.kind = 'resident')`,
    )).orderBy(memberships.createdAt);

/** Vagas para o mapa da escolha. Informa só se a vaga está livre para escolha, nunca de quem é. */
export const choiceSpots = (db: Conn, condominiumId: string) =>
  db.select({ id: spots.id, identifier: spots.identifier, floor: spots.floor, plan: spots.plan, location: spots.location, free: sql<boolean>`(${selectable})` }).from(spots)
    .where(eq(spots.condominiumId, condominiumId)).orderBy(spots.identifier);

/** `spotIds` vazio = o apartamento não tem vaga. Caso contrário, todas as que faltam, de uma vez. */
export async function chooseSpots(db: Db, a: Access, i: { apartmentId: string; spotIds: string[] }) {
  await db.transaction(async (tx) => {
    // A trava no apartamento serializa dois moradores da mesma unidade.
    const [apt] = await tx.select().from(apartments).where(eq(apartments.id, i.apartmentId)).for("update");
    const [member] = apt ? await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, a.user.id), eq(memberships.apartmentId, apt.id), eq(memberships.status, "active"))) : [];
    if (!apt || !member) throw new DomainError("Seu vínculo com este apartamento ainda não foi autorizado.");
    requireCan(a, "liberacoes.criar", apt.condominiumId);
    const [n] = await tx.select({ total: quota, linked: linked(a.user.id) }).from(apartments).innerJoin(condominiums, eq(condominiums.id, apartments.condominiumId)).where(eq(apartments.id, apt.id));
    const missing = n!.total - n!.linked;
    if (missing <= 0 || n!.total <= (apt.spotChosenCount ?? 0))
      throw new DomainError("A escolha deste apartamento já foi definida. Para alterar, fale com a administração.");

    const ids = [...new Set(i.spotIds)], names: string[] = [];
    if (!ids.length && n!.linked) throw new DomainError("Este apartamento já tem vaga. Escolha as que faltam ou fale com a administração.");
    if (ids.length) {
      if (ids.length !== missing) throw new DomainError(missing === 1 ? "Escolha uma vaga." : `Escolha as ${missing} vagas do apartamento antes de confirmar.`);
      // Trava em ordem fixa e confere a condição: se dois apartamentos disputarem uma vaga, só um consegue.
      const free = await tx.select({ id: spots.id, identifier: spots.identifier }).from(spots)
        .where(and(inArray(spots.id, ids), eq(spots.condominiumId, apt.condominiumId), selectable)).orderBy(spots.id).for("update");
      if (free.length !== ids.length) throw new DomainError(ids.length === 1 ? "Esta vaga não está mais disponível para escolha. Selecione outra ou fale com a administração." : "Uma das vagas não está mais disponível para escolha. Reveja a seleção ou fale com a administração.");
      await tx.update(spots).set({ apartmentId: apt.id, responsibleUserId: a.user.id }).where(inArray(spots.id, ids));
      names.push(...free.map((f) => f.identifier).sort());
    }
    await tx.update(apartments).set({ spotChosenAt: sql`now()`, spotChosenCount: n!.total }).where(eq(apartments.id, apt.id));
    await audit(tx, { actorId: a.user.id, condominiumId: apt.condominiumId, action: "escolher_vaga", resource: "apartamento", resourceId: apt.id, meta: { vaga: names.join(", ") || "sem vaga" } });

    if (names.length) for (const m of await otherHousemates(tx, apt.id, a.user.id)) await notifyUser(tx, m.id, {
      type: "vaga", title: `${a.user.name} escolheu ${names.length > 1 ? "as vagas" : "a vaga"} ${names.join(", ")} do apto ${apt.number}`,
      body: "Todos os moradores do apartamento podem usar e liberar.", href: "/app/vagas", dedupeKey: `escolha:${apt.id}:${m.id}:${Date.now()}`,
    });
    const managers = await tx.selectDistinct({ id: userRoles.userId }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(or(and(eq(roles.key, "admin_condominio"), eq(userRoles.condominiumId, apt.condominiumId)), and(eq(roles.key, "superadmin"), isNull(userRoles.condominiumId))));
    for (const m of managers) await notifyUser(tx, m.id, {
      type: "vaga", title: names.length ? `Apto ${apt.number} escolheu ${names.length > 1 ? "as vagas" : "a vaga"} ${names.join(", ")}` : `Apto ${apt.number} informou que não tem vaga`,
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
    await tx.update(apartments).set({ spotChosenAt: null, spotChosenCount: null }).where(eq(apartments.id, apartmentId));
    await audit(tx, { actorId: a.user.id, condominiumId: apt.condominiumId, action: "reabrir_escolha_vaga", resource: "apartamento", resourceId: apartmentId });
  });
}

/** Morador autorizado assume as vagas que a administração já havia ligado ao apartamento e estão sem responsável. */
export async function adoptApartmentSpots(tx: Tx, userId: string, apartmentId: string) {
  await tx.update(spots).set({ responsibleUserId: userId }).where(and(eq(spots.apartmentId, apartmentId), isNull(spots.responsibleUserId)));
}
