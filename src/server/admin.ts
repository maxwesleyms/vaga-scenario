import { and, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db";
import {
  apartments, blocks, condominiums, consents, invites, lgpdRequests, memberships, notifications, onboarding, ratings, releases, reservations,
  rolePermissions, roles, sessions, spotClaims, spots, userRoles, users,
} from "@/db/schema";
import { GLOBAL_ONLY, isPermission, type Permission } from "@/lib/permissions";
import { floorLabel, PLAN_SPOTS, PLAN_UPPER_SPOTS } from "@/lib/plan";
import { type Access, can, requireCan } from "./access";
import { audit } from "./audit";
import { issueInvite, requestMembership, revokeSessions } from "./auth";
import { type LogoFile, storeLogo } from "./condo-logo";
import { decrypt, hashPassword, randomToken } from "./crypto";
import { DomainError, ForbiddenError, pgError } from "./errors";
import { handOverSpots, holdsSpot, managesRelease } from "./household";
import { notifyGuest, notifyUser } from "./notifications";
import { adoptApartmentSpots } from "./spot-choice";

async function friendly<T>(duplicate: string, fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    const { code } = pgError(e);
    if (code === "23505") throw new DomainError(duplicate);
    if (code === "23503") throw new DomainError("Há registros vinculados a este item, por isso ele não pode ser alterado desta forma.");
    throw e;
  }
}

/* ---------- Condomínios e estrutura ---------- */

export type CondoInput = Omit<typeof condominiums.$inferInsert, "id" | "slug" | "createdAt" | "rulesVersion" | "timezone" | "logoVersion">;

export async function saveCondominium(db: Db, a: Access, id: string | null, i: Partial<CondoInput> & { name: string }, /** undefined mantém, null remove. */ logo?: LogoFile | null) {
  if (id) requireCan(a, "condominios.editar", id); else requireCan(a, "condominios.criar");
  return friendly("Já existe um condomínio com este nome.", () => db.transaction(async (tx) => {
    if (!id) {
      const slug = i.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || randomToken().slice(0, 8);
      const [c] = await tx.insert(condominiums).values({ ...i, slug }).returning();
      if (logo) await storeLogo(tx, c!.id, logo);
      await audit(tx, { actorId: a.user.id, condominiumId: c!.id, action: "criar", resource: "condominio", resourceId: c!.id, ...(logo && { meta: { logo: "incluído" } }) });
      return c!;
    }
    const [c] = await tx.update(condominiums).set(i).where(eq(condominiums.id, id)).returning();
    if (!c) throw new DomainError("Condomínio não encontrado.");
    if (logo !== undefined) await storeLogo(tx, id, logo);
    await audit(tx, { actorId: a.user.id, condominiumId: id, action: "editar", resource: "condominio", resourceId: id, ...(logo !== undefined && { meta: { logo: logo ? "alterado" : "removido" } }) });
    return c;
  }));
}

export type RulesInput = Pick<typeof condominiums.$inferSelect,
  "requiresApproval" | "allowCommunity" | "requirePlate" | "maxActiveReleases" | "maxDurationHours" | "allowedFrom" | "allowedTo" | "rulesText" | "retentionDays">;

export async function saveRules(db: Db, a: Access, id: string, i: RulesInput) {
  requireCan(a, "configuracoes.editar", id);
  if (i.allowedFrom >= i.allowedTo) throw new DomainError("O horário final precisa ser depois do inicial.", { allowedTo: "Deve ser depois do inicial" });
  await db.transaction(async (tx) => {
    const [old] = await tx.select().from(condominiums).where(eq(condominiums.id, id)).for("update");
    if (!old) throw new DomainError("Condomínio não encontrado.");
    const rulesVersion = old.rulesText === i.rulesText ? old.rulesVersion : old.rulesVersion + 1;
    await tx.update(condominiums).set({ ...i, rulesVersion }).where(eq(condominiums.id, id));
    await audit(tx, { actorId: a.user.id, condominiumId: id, action: "editar", resource: "regras", resourceId: id, meta: { rulesVersion } });
  });
}

export async function saveBlock(db: Db, a: Access, i: { id: string | null; condominiumId: string; name: string }) {
  requireCan(a, "blocos.editar", i.condominiumId);
  await friendly("Já existe um bloco com este nome.", async () => {
    if (i.id) {
      const [b] = await db.update(blocks).set({ name: i.name }).where(and(eq(blocks.id, i.id), eq(blocks.condominiumId, i.condominiumId))).returning();
      if (!b) throw new DomainError("Bloco não encontrado.");
    } else await db.insert(blocks).values({ condominiumId: i.condominiumId, name: i.name });
    await audit(db, { actorId: a.user.id, condominiumId: i.condominiumId, action: i.id ? "editar" : "criar", resource: "bloco", meta: { name: i.name } });
  });
}

/** Aceita "101, 102" e intervalos "101-108". */
export const parseApartments = (raw: string) => parseNumbers(raw, "apartamentos");
function parseNumbers(raw: string, what: string) {
  const out = new Set<string>();
  for (const part of raw.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean)) {
    const r = /^(\d{1,5})\s*-\s*(\d{1,5})$/.exec(part);
    if (r) {
      const [from, to] = [Number(r[1]), Number(r[2])];
      if (to < from || to - from > 200) throw new DomainError(`Intervalo inválido: ${part}`, { numbers: "Intervalo inválido" });
      for (let n = from; n <= to; n++) out.add(String(n));
    } else out.add(part.slice(0, 20));
  }
  if (!out.size || out.size > 1000) throw new DomainError(`Informe de 1 a 1000 ${what}.`, { numbers: "Informe os números" });
  return [...out];
}

export async function addApartments(db: Db, a: Access, i: { condominiumId: string; blockId: string; numbers: string; spotCount?: number | null }) {
  requireCan(a, "apartamentos.editar", i.condominiumId);
  const values = parseApartments(i.numbers).map((number) => ({ condominiumId: i.condominiumId, blockId: i.blockId, number, spotCount: i.spotCount ?? null }));
  const created = await friendly("Apartamento já cadastrado.", () => db.insert(apartments).values(values).onConflictDoNothing().returning({ id: apartments.id }));
  await audit(db, { actorId: a.user.id, condominiumId: i.condominiumId, action: "criar", resource: "apartamento", meta: { quantidade: created.length } });
  return created.length;
}

/** Quantas vagas têm os apartamentos informados; `null` volta ao padrão do condomínio. */
export async function setSpotCount(db: Db, a: Access, i: { condominiumId: string; blockId: string; numbers: string; spotCount: number | null }) {
  requireCan(a, "apartamentos.editar", i.condominiumId);
  const rows = await db.update(apartments).set({ spotCount: i.spotCount })
    .where(and(eq(apartments.condominiumId, i.condominiumId), eq(apartments.blockId, i.blockId), inArray(apartments.number, parseApartments(i.numbers)))).returning({ id: apartments.id });
  if (!rows.length) throw new DomainError("Nenhum desses apartamentos está cadastrado neste bloco.", { numbers: "Confira os números" });
  await audit(db, { actorId: a.user.id, condominiumId: i.condominiumId, action: "definir_vagas", resource: "apartamento", meta: { numeros: i.numbers.slice(0, 200), vagas: i.spotCount ?? "padrao", quantidade: rows.length } });
  return rows.length;
}

export async function removeStructure(db: Db, a: Access, kind: "bloco" | "apartamento", id: string) {
  const table = kind === "bloco" ? blocks : apartments;
  const [row] = await db.select({ condo: table.condominiumId }).from(table).where(eq(table.id, id));
  if (!row) throw new DomainError("Registro não encontrado.");
  requireCan(a, kind === "bloco" ? "blocos.editar" : "apartamentos.editar", row.condo);
  await friendly("", () => db.delete(table).where(eq(table.id, id)));
  await audit(db, { actorId: a.user.id, condominiumId: row.condo, action: "excluir", resource: kind, resourceId: id });
}

/* ---------- Vagas ---------- */

export type SpotInput = {
  id: string | null; condominiumId: string; blockId: string | null; identifier: string; location: string; size: "P" | "M" | "G" | null;
  kind: "resident" | "visitor" | "accessible"; active: boolean; responsibleUserId: string | null; notes: string; floor: number;
  /** Texto "Bloco, número", como aparece na lista. */
  apartment: string;
};

async function assertResident(tx: Tx, userId: string, condominiumId: string) {
  const [m] = await tx.select({ id: memberships.id }).from(memberships).innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.userId, userId), eq(memberships.condominiumId, condominiumId), eq(memberships.status, "active"), eq(users.status, "active"))).limit(1);
  if (!m) throw new DomainError("O responsável precisa ser um morador autorizado deste condomínio.", { responsibleUserId: "Morador não autorizado" });
}
const openReleases = (tx: Tx, spotId: string) =>
  tx.$count(releases, and(eq(releases.spotId, spotId), eq(releases.status, "active"), gt(releases.endsAt, sql`now()`)));

export async function saveSpot(db: Db, a: Access, i: SpotInput) {
  requireCan(a, "vagas.editar", i.condominiumId);
  const { id, condominiumId, apartment, ...rest } = i;
  return friendly("Já existe uma vaga com este identificador.", () => db.transaction(async (tx) => {
    const data = { ...rest, location: rest.location || (rest.floor ? floorLabel(rest.floor) : ""), apartmentId: await apartmentByLabel(tx, condominiumId, apartment) };
    if (data.responsibleUserId) await assertResident(tx, data.responsibleUserId, condominiumId);
    // Vaga ligada a um apartamento sem responsável informado: assume o morador autorizado há mais tempo.
    if (data.apartmentId && !data.responsibleUserId) {
      const [m] = await tx.select({ id: memberships.userId }).from(memberships).innerJoin(users, eq(users.id, memberships.userId))
        .where(and(eq(memberships.apartmentId, data.apartmentId), eq(memberships.status, "active"), eq(users.status, "active"))).orderBy(memberships.createdAt).limit(1);
      data.responsibleUserId = m?.id ?? null;
    }
    let spotId = id;
    if (id) {
      const [old] = await tx.select().from(spots).where(and(eq(spots.id, id), eq(spots.condominiumId, condominiumId))).for("update");
      if (!old) throw new DomainError("Vaga não encontrada.");
      if ((old.responsibleUserId !== data.responsibleUserId || old.apartmentId !== data.apartmentId || (old.active && !data.active)) && (await openReleases(tx, id)))
        throw new DomainError("Há liberações abertas nesta vaga. Aguarde o término ou peça o cancelamento ao morador.");
      await tx.update(spots).set(data).where(eq(spots.id, id));
    } else {
      const [s] = await tx.insert(spots).values({ condominiumId, ...data }).returning();
      spotId = s!.id;
    }
    await audit(tx, { actorId: a.user.id, condominiumId, action: id ? "editar" : "criar", resource: "vaga", resourceId: spotId!, meta: { identifier: i.identifier } });
    return spotId!;
  }));
}

async function apartmentByLabel(tx: Tx, condominiumId: string, label: string) {
  if (!label) return null;
  const [found] = await tx.select({ id: apartments.id }).from(apartments).innerJoin(blocks, eq(blocks.id, apartments.blockId))
    .where(and(eq(apartments.condominiumId, condominiumId), sql`lower(${blocks.name} || ', ' || ${apartments.number}) = lower(${label})`));
  if (!found) throw new DomainError("Apartamento não localizado.", { apartment: "Escolha um apartamento da lista" });
  return found.id;
}

/** Cadastra em lote as vagas de um andar, por exemplo "64-120" com prefixo "G-". */
export async function addSpots(db: Db, a: Access, i: { condominiumId: string; numbers: string; prefix: string; floor: number }) {
  requireCan(a, "vagas.editar", i.condominiumId);
  const values = parseNumbers(i.numbers, "vagas").map((n) => ({
    condominiumId: i.condominiumId, floor: i.floor, location: floorLabel(i.floor),
    identifier: (i.prefix + (/^\d+$/.test(n) ? n.padStart(3, "0") : n)).slice(0, 20),
  }));
  const rows = await db.insert(spots).values(values).onConflictDoNothing().returning({ id: spots.id });
  await audit(db, { actorId: a.user.id, condominiumId: i.condominiumId, action: "criar", resource: "vaga", meta: { quantidade: rows.length, andar: i.floor } });
  return rows.length;
}

/** Cria as vagas das duas folhas. As já cadastradas só recebem andar e posição, e apenas se ainda não tinham posição. */
export async function importPlan(db: Db, a: Access, condominiumId: string) {
  requireCan(a, "vagas.editar", condominiumId);
  const values = [...PLAN_SPOTS.map((s) => ({ ...s, floor: 0, condominiumId })), ...PLAN_UPPER_SPOTS.map((s) => ({ ...s, floor: 1, condominiumId }))];
  const rows = await db.insert(spots).values(values).onConflictDoUpdate({
    target: [spots.condominiumId, spots.identifier], setWhere: isNull(spots.plan),
    set: { plan: sql`excluded.plan`, floor: sql`excluded.floor`, location: sql`excluded.location`, size: sql`excluded.size` },
  }).returning({ id: spots.id });
  await audit(db, { actorId: a.user.id, condominiumId, action: "importar_planta", resource: "vaga", meta: { quantidade: rows.length } });
  return rows.length;
}

/** Pedidos feitos antes da escolha pelo mapa: continuam podendo ser respondidos. */
export async function decideClaim(db: Db, a: Access, id: string, approve: boolean) {
  await db.transaction(async (tx) => {
    const [c] = await tx.select().from(spotClaims).where(eq(spotClaims.id, id)).for("update");
    if (!c) throw new DomainError("Pedido não encontrado.");
    requireCan(a, "vagas.editar", c.condominiumId);
    if (c.status !== "pending") throw new DomainError("Este pedido já foi respondido.");
    const [s] = await tx.select().from(spots).where(eq(spots.id, c.spotId)).for("update");
    if (approve) {
      await assertResident(tx, c.userId, c.condominiumId);
      if (await openReleases(tx, c.spotId)) throw new DomainError("Há liberações abertas nesta vaga pelo responsável atual.");
      const units = await tx.select({ id: memberships.apartmentId }).from(memberships)
        .where(and(eq(memberships.userId, c.userId), eq(memberships.condominiumId, c.condominiumId), eq(memberships.status, "active")));
      await tx.update(spots).set({ responsibleUserId: c.userId, apartmentId: units.length === 1 ? units[0]!.id : null }).where(eq(spots.id, c.spotId));
    }
    await tx.update(spotClaims).set({ status: approve ? "approved" : "rejected" }).where(eq(spotClaims.id, id));
    await notifyUser(tx, c.userId, { type: "vaga", title: approve ? `Vaga ${s!.identifier} vinculada a você` : `Pedido da vaga ${s!.identifier} não aprovado`, href: "/app/vagas", dedupeKey: `claim:${id}` });
    await audit(tx, { actorId: a.user.id, condominiumId: c.condominiumId, action: approve ? "aprovar" : "recusar", resource: "pedido_vaga", resourceId: id });
  });
}

/* ---------- Usuários ---------- */

async function cancelOpenReleases(tx: Tx, userId: string, condominiumId?: string) {
  const gone = await tx.update(releases).set({ status: "cancelled", cancelledAt: sql`now()` }).where(and(
    eq(releases.createdBy, userId), eq(releases.status, "active"), gt(releases.endsAt, sql`now()`), condominiumId ? eq(releases.condominiumId, condominiumId) : undefined,
  )).returning({ id: releases.id });
  if (!gone.length) return;
  const res = await tx.update(reservations).set({ status: "cancelled" })
    .where(and(inArray(reservations.releaseId, gone.map((g) => g.id)), inArray(reservations.status, ["pending", "confirmed"]))).returning({ id: reservations.id });
  for (const r of res) await notifyGuest(tx, r.id, { type: "cancelada", title: "Sua reserva foi cancelada", body: "A liberação da vaga foi encerrada pela administração.", dedupeKey: `cancelada:g:${r.id}` });
}

export async function decideMembership(db: Db, a: Access, id: string, approve: boolean) {
  await db.transaction(async (tx) => {
    const [m] = await tx.select().from(memberships).where(eq(memberships.id, id)).for("update");
    if (!m) throw new DomainError("Pedido não encontrado.");
    requireCan(a, "usuarios.autorizar", m.condominiumId);
    const [role] = await tx.select().from(roles).where(eq(roles.key, "morador"));
    await tx.update(memberships).set({ status: approve ? "active" : "rejected", decidedBy: a.user.id, decidedAt: sql`now()` }).where(eq(memberships.id, id));
    if (approve) {
      await tx.insert(userRoles).values({ userId: m.userId, roleId: role!.id, condominiumId: m.condominiumId }).onConflictDoNothing();
      await adoptApartmentSpots(tx, m.userId, m.apartmentId);
    }
    else {
      await handOverSpots(tx, m.userId, m.apartmentId);
      const others = await tx.$count(memberships, and(eq(memberships.userId, m.userId), eq(memberships.condominiumId, m.condominiumId), eq(memberships.status, "active")));
      if (!others) {
        await cancelOpenReleases(tx, m.userId, m.condominiumId);
        await tx.update(spots).set({ responsibleUserId: null }).where(and(eq(spots.responsibleUserId, m.userId), eq(spots.condominiumId, m.condominiumId)));
        await tx.delete(userRoles).where(and(eq(userRoles.userId, m.userId), eq(userRoles.condominiumId, m.condominiumId), eq(userRoles.roleId, role!.id)));
      }
    }
    await notifyUser(tx, m.userId, {
      type: "aprovacao", title: approve ? "Seu acesso foi autorizado" : "Seu vínculo com a unidade não está autorizado",
      body: approve ? "Você já pode liberar e utilizar vagas." : "Em caso de dúvida, fale com a administração do condomínio.", href: "/app", dedupeKey: `vinculo:${id}:${Date.now()}`,
    });
    await audit(tx, { actorId: a.user.id, condominiumId: m.condominiumId, action: approve ? "autorizar" : "revogar", resource: "vinculo", resourceId: id });
  });
}

/** Impede escalada: só concede papel cujas permissões o próprio usuário possui; administradores, só o superadministrador cria. */
async function assertGrantable(db: Db | Tx, a: Access, roleId: string, condominiumId: string | null) {
  const [role] = await db.select().from(roles).where(eq(roles.id, roleId));
  if (!role || role.key === "visitante") throw new DomainError("Perfil inválido.");
  if (!condominiumId) {
    if (!a.superadmin) throw new ForbiddenError();
    return role;
  }
  if (role.key === "superadmin") throw new DomainError("O perfil de superadministrador é global: não selecione condomínio.");
  requireCan(a, "usuarios.convidar", condominiumId);
  if (a.superadmin) return role;
  const perms = (await db.select().from(rolePermissions).where(eq(rolePermissions.roleId, roleId))).map((p) => p.permission as Permission);
  const residentOnly: Permission[] = ["liberacoes.criar", "reservas.criar"];
  if (perms.includes("admin.acessar") || perms.some((p) => !residentOnly.includes(p) && !can(a, p, condominiumId))) throw new ForbiddenError();
  return role;
}

export async function inviteUser(db: Db, a: Access, i: { email: string; name: string; roleId: string; condominiumId: string | null; apartmentId: string | null }) {
  const role = await assertGrantable(db, a, i.roleId, i.condominiumId);
  if (role.key === "morador" && !i.apartmentId) throw new DomainError("Selecione o apartamento do morador.", { apartmentId: "Selecione o apartamento" });
  if (i.apartmentId) {
    const [apt] = await db.select({ id: apartments.id }).from(apartments).where(and(eq(apartments.id, i.apartmentId), eq(apartments.condominiumId, i.condominiumId ?? i.apartmentId)));
    if (!apt) throw new DomainError("O apartamento não pertence ao condomínio selecionado.", { apartmentId: "Apartamento de outro condomínio" });
  }
  const invite = await issueInvite(db, { ...i, createdBy: a.user.id });
  await audit(db, { actorId: a.user.id, condominiumId: i.condominiumId, action: "convidar", resource: "usuario", resourceId: invite.id, meta: { perfil: role.key } });
}

async function openInvite(db: Db, a: Access, id: string) {
  const [i] = await db.select().from(invites).where(and(eq(invites.id, id), isNull(invites.usedAt), isNull(invites.revokedAt)));
  if (!i) throw new DomainError("Convite não encontrado ou já utilizado.");
  await assertGrantable(db, a, i.roleId, i.condominiumId);
  return i;
}
export async function resendInvite(db: Db, a: Access, id: string) {
  const i = await openInvite(db, a, id);
  await issueInvite(db, { email: i.email, name: i.name, roleId: i.roleId, condominiumId: i.condominiumId, apartmentId: i.apartmentId, createdBy: a.user.id });
  await audit(db, { actorId: a.user.id, condominiumId: i.condominiumId, action: "reenviar_convite", resource: "usuario", resourceId: id });
}
export async function revokeInvite(db: Db, a: Access, id: string) {
  const i = await openInvite(db, a, id);
  await db.update(invites).set({ revokedAt: sql`now()` }).where(eq(invites.id, id));
  await audit(db, { actorId: a.user.id, condominiumId: i.condominiumId, action: "revogar_convite", resource: "usuario", resourceId: id });
}

/** A conta é única entre condomínios: um administrador local só a altera se ela for exclusiva dos seus. */
async function assertManageUser(tx: Tx, a: Access, p: Permission, userId: string) {
  if (a.global.has(p)) return;
  const links = await tx.select({ condo: userRoles.condominiumId, key: roles.key }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId)).where(eq(userRoles.userId, userId));
  const mem = await tx.select({ condo: memberships.condominiumId }).from(memberships).where(eq(memberships.userId, userId));
  const condos = [...links, ...mem].map((l) => l.condo);
  if (!condos.length || condos.some((c) => !can(a, p, c))) throw new DomainError("Esta conta também pertence a outro condomínio. Revogue o vínculo da unidade ou acione o suporte.");
  if (links.some((l) => l.key !== "morador")) throw new ForbiddenError();
}

async function assertNotLastSuperadmin(tx: Tx, userId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('superadmin'))`);
  const rows = await tx.select({ id: userRoles.userId }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId)).innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(eq(roles.key, "superadmin"), eq(users.status, "active")));
  if (rows.length === 1 && rows[0]!.id === userId) throw new DomainError("É preciso manter ao menos um superadministrador ativo.");
}

export async function setUserStatus(db: Db, a: Access, userId: string, active: boolean) {
  if (userId === a.user.id) throw new DomainError("Você não pode desativar a própria conta por aqui.");
  await db.transaction(async (tx) => {
    await assertManageUser(tx, a, "usuarios.suspender", userId);
    if (!active) await assertNotLastSuperadmin(tx, userId);
    const [u] = await tx.update(users).set({ status: active ? "active" : "suspended" }).where(and(eq(users.id, userId), ne(users.status, "anonymized"))).returning();
    if (!u) throw new DomainError("Usuário não encontrado.");
    if (!active) await revokeSessions(tx, userId);
    await audit(tx, { actorId: a.user.id, action: active ? "ativar" : "desativar", resource: "usuario", resourceId: userId });
  });
}

export async function renameUser(db: Db, a: Access, userId: string, name: string) {
  await db.transaction(async (tx) => {
    await assertManageUser(tx, a, "usuarios.editar", userId);
    await tx.update(users).set({ name }).where(and(eq(users.id, userId), ne(users.status, "anonymized")));
    await audit(tx, { actorId: a.user.id, action: "editar", resource: "usuario", resourceId: userId });
  });
}

export async function grantRole(db: Db, a: Access, i: { userId: string; roleId: string; condominiumId: string | null }) {
  await db.transaction(async (tx) => {
    const role = await assertGrantable(tx, a, i.roleId, i.condominiumId);
    if (role.key === "morador") throw new DomainError("O perfil Morador é concedido ao autorizar o vínculo com a unidade.");
    if (!a.superadmin) await assertManageUser(tx, a, "usuarios.editar", i.userId);
    await tx.insert(userRoles).values(i).onConflictDoNothing();
    await audit(tx, { actorId: a.user.id, condominiumId: i.condominiumId, action: "atribuir_perfil", resource: "usuario", resourceId: i.userId, meta: { perfil: role.key } });
  });
}

export async function revokeRole(db: Db, a: Access, userRoleId: string) {
  await db.transaction(async (tx) => {
    const [ur] = await tx.select({ ur: userRoles, key: roles.key }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId)).where(eq(userRoles.id, userRoleId));
    if (!ur) throw new DomainError("Atribuição não encontrada.");
    if (ur.key === "morador") throw new DomainError("Para remover o perfil Morador, revogue o vínculo com a unidade.");
    await assertGrantable(tx, a, ur.ur.roleId, ur.ur.condominiumId);
    if (ur.key === "superadmin") await assertNotLastSuperadmin(tx, ur.ur.userId);
    await tx.delete(userRoles).where(eq(userRoles.id, userRoleId));
    await audit(tx, { actorId: a.user.id, condominiumId: ur.ur.condominiumId, action: "remover_perfil", resource: "usuario", resourceId: ur.ur.userId, meta: { perfil: ur.key } });
  });
}

/* ---------- Perfis e permissões ---------- */

export async function createRole(db: Db, a: Access, i: { name: string; description: string }) {
  if (!a.superadmin) throw new ForbiddenError();
  const key = `custom_${randomToken().slice(0, 10)}`;
  await friendly("Perfil já existe.", () => db.insert(roles).values({ ...i, key }));
  await audit(db, { actorId: a.user.id, action: "criar", resource: "perfil", meta: { name: i.name } });
}
export async function deleteRole(db: Db, a: Access, id: string) {
  if (!a.superadmin) throw new ForbiddenError();
  await friendly("", async () => {
    const [r] = await db.delete(roles).where(and(eq(roles.id, id), eq(roles.isSystem, false))).returning();
    if (!r) throw new DomainError("Perfis do sistema não podem ser excluídos.");
    await audit(db, { actorId: a.user.id, action: "excluir", resource: "perfil", meta: { name: r.name } });
  });
}
export async function setRolePermissions(db: Db, a: Access, roleId: string, wanted: string[]) {
  if (!a.superadmin) throw new ForbiddenError();
  await db.transaction(async (tx) => {
    const [r] = await tx.select().from(roles).where(eq(roles.id, roleId)).for("update");
    if (!r) throw new DomainError("Perfil não encontrado.");
    if (r.key === "superadmin" || r.key === "visitante") throw new DomainError("As permissões deste perfil são fixas.");
    const perms = [...new Set(wanted.filter(isPermission))];
    if (r.isSystem && perms.some((p) => GLOBAL_ONLY.includes(p))) throw new DomainError("Permissões globais não se aplicam a este perfil.");
    await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
    if (perms.length) await tx.insert(rolePermissions).values(perms.map((permission) => ({ roleId, permission })));
    await audit(tx, { actorId: a.user.id, action: "editar", resource: "permissoes", resourceId: roleId, meta: { perfil: r.key, permissoes: perms } });
  });
}

/* ---------- Demais ---------- */

export async function setRatingHidden(db: Db, a: Access, id: string, hidden: boolean) {
  const [r] = await db.select().from(ratings).where(eq(ratings.id, id));
  if (!r) throw new DomainError("Avaliação não encontrada.");
  requireCan(a, "avaliacoes.moderar", r.condominiumId);
  await db.update(ratings).set({ hidden }).where(eq(ratings.id, id));
  await audit(db, { actorId: a.user.id, condominiumId: r.condominiumId, action: hidden ? "ocultar" : "exibir", resource: "avaliacao", resourceId: id });
}

/** Exibe o contato somente sob demanda e deixa registro de quem consultou. */
export async function revealContact(db: Db, a: Access, reservationId: string) {
  const [row] = await db.select({ r: reservations, manages: managesRelease(a.user.id) }).from(reservations).innerJoin(releases, eq(releases.id, reservations.releaseId)).innerJoin(spots, eq(spots.id, releases.spotId)).where(eq(reservations.id, reservationId));
  if (!row) throw new DomainError("Reserva não encontrada.");
  if (!row.manages) requireCan(a, "reservas.ver", row.r.condominiumId);
  await audit(db, { actorId: a.user.id, condominiumId: row.r.condominiumId, action: "consultar_contato", resource: "reserva", resourceId: reservationId });
  const c = decrypt(row.r.guestContact), p = decrypt(row.r.plate);
  return c ? [c, p && `placa ${p}`].filter(Boolean).join(", ") : "Dados já removidos pelo prazo de retenção";
}

export async function addMembership(db: Db, userId: string, apartmentId: string, condominiumId: string) {
  await db.transaction((tx) => requestMembership(tx, userId, apartmentId, condominiumId));
}

/** Exclusão pelo titular: remove dados pessoais e mantém registros de uso sem identificação. */
export async function anonymizeUser(db: Db, userId: string) {
  const passwordHash = await hashPassword(randomToken());
  await db.transaction(async (tx) => {
    await assertNotLastSuperadmin(tx, userId);
    await cancelOpenReleases(tx, userId);
    const mine = await tx.update(reservations).set({ status: "cancelled" }).where(and(eq(reservations.userId, userId), inArray(reservations.status, ["pending", "confirmed"]), gt(reservations.endsAt, sql`now()`))).returning();
    for (const r of mine) {
      const [rel] = await tx.select().from(releases).where(eq(releases.id, r.releaseId));
      await notifyUser(tx, rel!.createdBy, { type: "cancelada", title: "Uma reserva foi cancelada", href: `/app/liberacoes/${r.releaseId}`, dedupeKey: `cancelada:o:${r.id}` });
    }
    await tx.update(reservations).set({ guestName: "Visitante", guestContact: null, plate: null, emailOptIn: false, anonymizedAt: sql`now()` }).where(eq(reservations.userId, userId));
    for (const m of await tx.select({ id: memberships.apartmentId }).from(memberships).where(eq(memberships.userId, userId))) await handOverSpots(tx, userId, m.id);
    await tx.update(spots).set({ responsibleUserId: null }).where(eq(spots.responsibleUserId, userId));
    await tx.update(memberships).set({ status: "rejected" }).where(eq(memberships.userId, userId));
    await tx.delete(userRoles).where(eq(userRoles.userId, userId));
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await tx.delete(notifications).where(eq(notifications.userId, userId));
    await tx.delete(onboarding).where(eq(onboarding.userId, userId));
    const [u] = await tx.select({ email: users.email }).from(users).where(eq(users.id, userId));
    await tx.update(invites).set({ email: "removido@invalid", name: "Removido", revokedAt: sql`coalesce(revoked_at, now())` }).where(eq(invites.email, u!.email));
    await tx.update(users).set({ name: "Conta removida", email: `${userId}@removido.invalid`, passwordHash, status: "anonymized", emailNotifications: false }).where(eq(users.id, userId));
    await audit(tx, { actorId: userId, action: "excluir_conta", resource: "usuario", resourceId: userId });
  });
}

/** Cópia dos dados do titular (LGPD, art. 18: acesso e portabilidade). */
export async function exportUserData(db: Db, userId: string) {
  const [u] = await db.select({ nome: users.name, email: users.email, criadoEm: users.createdAt, notificacoesEmail: users.emailNotifications }).from(users).where(eq(users.id, userId));
  const vinculos = await db.select({ condominio: condominiums.name, apartamento: apartments.number, situacao: memberships.status }).from(memberships)
    .innerJoin(condominiums, eq(condominiums.id, memberships.condominiumId)).innerJoin(apartments, eq(apartments.id, memberships.apartmentId)).where(eq(memberships.userId, userId));
  const vagas = await db.select({ identificador: spots.identifier, condominio: condominiums.name }).from(spots).innerJoin(condominiums, eq(condominiums.id, spots.condominiumId)).where(holdsSpot(userId));
  const liberacoes = await db.select({ inicio: releases.startsAt, termino: releases.endsAt, situacao: releases.status, observacoes: releases.notes }).from(releases).where(eq(releases.createdBy, userId));
  const res = await db.select().from(reservations).where(eq(reservations.userId, userId));
  const aceites = await db.select({ tipo: consents.kind, versao: consents.version, concedido: consents.granted, em: consents.createdAt }).from(consents).where(eq(consents.userId, userId));
  const sessoes = await db.select({ dispositivo: sessions.device, criadaEm: sessions.createdAt, ultimoUso: sessions.lastSeenAt }).from(sessions).where(eq(sessions.userId, userId));
  return {
    titular: u, vinculos, vagas, liberacoes, aceites, sessoes,
    reservas: res.map((r) => ({ inicio: r.startsAt, termino: r.endsAt, situacao: r.status, contato: decrypt(r.guestContact), placa: decrypt(r.plate) })),
  };
}

export async function setLgpdStatus(db: Db, a: Access, id: string, status: "open" | "in_progress" | "closed") {
  requireCan(a, "lgpd.atender");
  await db.update(lgpdRequests).set({ status, closedAt: status === "closed" ? sql`now()` as never : null }).where(eq(lgpdRequests.id, id));
  await audit(db, { actorId: a.user.id, action: "atualizar", resource: "solicitacao_lgpd", resourceId: id, meta: { status } });
}

