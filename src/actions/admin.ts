"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import * as v from "@/lib/validation";
import { type ActionState, run } from "@/server/action";
import * as admin from "@/server/admin";
import { audit } from "@/server/audit";
import { requireCan } from "@/server/access";
import { background } from "@/server/background";
import { readLogo } from "@/server/condo-logo";
import { dispatchEmails } from "@/server/notifications";
import { actionUser } from "@/server/session";
import { setSetting } from "@/server/settings";
import { reopenChoice } from "@/server/spot-choice";

// Cada serviço em server/admin.ts valida a permissão no condomínio do registro.
type S = Promise<ActionState>;
const done = async (message: string) => {
  await background(() => dispatchEmails(db));
  revalidatePath("/admin", "layout");
  return { message };
};
const byId = z.object({ id: v.uuid });
const decision = byId.extend({ decision: z.enum(["approve", "reject"]) });
const int = (min: number, max: number) => z.coerce.number({ error: "Informe um número" }).int().min(min, `Mínimo ${min}`).max(max, `Máximo ${max}`);

const target = z.string().regex(/^[0-9a-f-]{36}\|[0-9a-f-]{36}$/, "Selecione o bloco");
/** Vazio = padrão do condomínio. */
const spotCount = z.union([z.literal("").transform(() => null), int(0, 10)]);

export async function saveCondominiumAction(_: ActionState, form: FormData): S {
  return run(z.object({ id: v.optionalUuid, name: v.name, address: z.string().trim().max(200).default(""), city: z.string().trim().max(100).default(""), spotsPerApartment: int(1, 10), active: v.checkbox, logoRemove: v.checkbox }), form, async ({ id, active, logoRemove, ...d }) => {
    const a = await actionUser(), logo = (await readLogo(form.get("logo"))) ?? (logoRemove ? null : undefined);
    await admin.saveCondominium(db, a, id, id ? { ...d, active } : d, logo);
    return done(id ? "Condomínio atualizado." : "Condomínio criado.");
  });
}
export async function saveRulesAction(_: ActionState, form: FormData): S {
  return run(z.object({
    id: v.uuid, requiresApproval: v.checkbox, allowCommunity: v.checkbox, requirePlate: v.checkbox, maxActiveReleases: int(1, 100), maxDurationHours: int(1, 720),
    allowedFrom: v.hhmm, allowedTo: v.hhmm, rulesText: z.string().trim().max(4000).default(""), retentionDays: int(7, 730),
  }), form, async ({ id, ...d }) => { await admin.saveRules(db, await actionUser(), id, d); return done("Regras atualizadas."); });
}
export async function saveBlockAction(_: ActionState, form: FormData): S {
  return run(z.object({ id: v.optionalUuid, condominiumId: v.uuid, name: v.shortText("o nome do bloco", 40) }), form, async (d) => { await admin.saveBlock(db, await actionUser(), d); return done("Bloco salvo."); });
}
export async function addApartmentsAction(_: ActionState, form: FormData): S {
  return run(z.object({ target, numbers: z.string().trim().min(1, "Informe os números").max(5000), spotCount }), form, async (d) => {
    const [condominiumId, blockId] = d.target.split("|") as [string, string];
    return done(`${await admin.addApartments(db, await actionUser(), { condominiumId, blockId, numbers: d.numbers, spotCount: d.spotCount })} apartamento(s) cadastrado(s).`);
  });
}
export async function setSpotCountAction(_: ActionState, form: FormData): S {
  return run(z.object({ target, numbers: z.string().trim().min(1, "Informe os números").max(5000), spotCount }), form, async (d) => {
    const [condominiumId, blockId] = d.target.split("|") as [string, string];
    return done(`${await admin.setSpotCount(db, await actionUser(), { condominiumId, blockId, numbers: d.numbers, spotCount: d.spotCount })} apartamento(s) alterado(s).`);
  });
}
export async function removeStructureAction(_: ActionState, form: FormData): S {
  return run(byId.extend({ kind: z.enum(["bloco", "apartamento"]) }), form, async (d) => { await admin.removeStructure(db, await actionUser(), d.kind, d.id); return done("Registro excluído."); });
}
export async function saveSpotAction(_: ActionState, form: FormData): S {
  return run(z.object({
    id: v.optionalUuid, condominiumId: v.uuid, blockId: v.optionalUuid, identifier: v.shortText("o identificador", 20), location: z.string().trim().max(120).default(""),
    size: z.enum(["P", "M", "G", ""]).default("").transform((s) => s || null), kind: z.enum(["resident", "visitor", "accessible"]), active: v.checkbox, responsibleUserId: v.optionalUuid, notes: v.notes,
    floor: int(-5, 50), apartment: z.string().trim().max(80).default(""),
  }), form, async (d) => { await admin.saveSpot(db, await actionUser(), d); return done("Vaga salva."); });
}
export async function addSpotsAction(_: ActionState, form: FormData): S {
  return run(z.object({ condominiumId: v.uuid, numbers: z.string().trim().min(1, "Informe os números").max(5000), prefix: z.string().trim().max(8).default(""), floor: int(-5, 50) }), form,
    async (d) => done(`${await admin.addSpots(db, await actionUser(), d)} vaga(s) cadastrada(s).`));
}
export async function reopenChoiceAction(_: ActionState, form: FormData): S {
  return run(byId, form, async (d) => { await reopenChoice(db, await actionUser(), d.id); return done("O morador poderá escolher a vaga novamente."); });
}
export async function importPlanAction(_: ActionState, form: FormData): S {
  return run(byId, form, async (d) => done(`${await admin.importPlan(db, await actionUser(), d.id)} vaga(s) importada(s) da planta.`));
}
export async function decideClaimAction(_: ActionState, form: FormData): S {
  return run(decision, form, async (d) => { await admin.decideClaim(db, await actionUser(), d.id, d.decision === "approve"); return done("Pedido respondido."); });
}
export async function decideMembershipAction(_: ActionState, form: FormData): S {
  return run(decision, form, async (d) => { await admin.decideMembership(db, await actionUser(), d.id, d.decision === "approve"); return done(d.decision === "approve" ? "Morador autorizado." : "Vínculo não autorizado."); });
}
export async function inviteUserAction(_: ActionState, form: FormData): S {
  return run(z.object({ name: v.name, email: v.email, roleId: v.uuid, condominiumId: v.optionalUuid, apartmentId: v.optionalUuid }), form, async (d) => { await admin.inviteUser(db, await actionUser(), d); return done("Convite enviado."); });
}
export async function inviteAction(_: ActionState, form: FormData): S {
  return run(byId.extend({ op: z.enum(["resend", "revoke"]) }), form, async (d) => {
    const a = await actionUser();
    if (d.op === "resend") await admin.resendInvite(db, a, d.id); else await admin.revokeInvite(db, a, d.id);
    return done(d.op === "resend" ? "Convite reenviado." : "Convite revogado.");
  });
}
export async function userStatusAction(_: ActionState, form: FormData): S {
  return run(byId.extend({ active: z.enum(["1", "0"]) }), form, async (d) => { await admin.setUserStatus(db, await actionUser(), d.id, d.active === "1"); return done(d.active === "1" ? "Usuário ativado." : "Usuário desativado e sessões encerradas."); });
}
export async function renameUserAction(_: ActionState, form: FormData): S {
  return run(byId.extend({ name: v.name }), form, async (d) => { await admin.renameUser(db, await actionUser(), d.id, d.name); return done("Usuário atualizado."); });
}
export async function grantRoleAction(_: ActionState, form: FormData): S {
  return run(z.object({ userId: v.uuid, roleId: v.uuid, condominiumId: v.optionalUuid }), form, async (d) => { await admin.grantRole(db, await actionUser(), d); return done("Perfil atribuído."); });
}
export async function revokeRoleAction(_: ActionState, form: FormData): S {
  return run(byId, form, async (d) => { await admin.revokeRole(db, await actionUser(), d.id); return done("Perfil removido."); });
}
export async function createRoleAction(_: ActionState, form: FormData): S {
  return run(z.object({ name: v.shortText("o nome", 60), description: z.string().trim().max(200).default("") }), form, async (d) => { await admin.createRole(db, await actionUser(), d); return done("Perfil criado. Defina as permissões dele."); });
}
export async function deleteRoleAction(_: ActionState, form: FormData): S {
  return run(byId, form, async (d) => { await admin.deleteRole(db, await actionUser(), d.id); return done("Perfil excluído."); });
}
export async function rolePermissionsAction(_: ActionState, form: FormData): S {
  return run(byId, form, async (d) => { await admin.setRolePermissions(db, await actionUser(), d.id, form.getAll("permission").map(String)); return done("Permissões salvas."); });
}
export async function hideRatingAction(_: ActionState, form: FormData): S {
  return run(byId.extend({ hidden: z.enum(["1", "0"]) }), form, async (d) => { await admin.setRatingHidden(db, await actionUser(), d.id, d.hidden === "1"); return done(d.hidden === "1" ? "Comentário ocultado." : "Comentário visível."); });
}
export async function lgpdStatusAction(_: ActionState, form: FormData): S {
  return run(byId.extend({ status: z.enum(["open", "in_progress", "closed"]) }), form, async (d) => { await admin.setLgpdStatus(db, await actionUser(), d.id, d.status); return done("Solicitação atualizada."); });
}
export async function globalSettingsAction(_: ActionState, form: FormData): S {
  return run(z.object({ signup_open: v.checkbox, controller_name: z.string().trim().max(150).default(""), privacy_email: z.union([z.literal(""), v.email]), audit_retention_days: int(30, 3650) }), form, async (d) => {
    const a = await actionUser();
    requireCan(a, "configuracoes.editar"); // sem condomínio: somente escopo global
    await setSetting(db, "signup_open", String(d.signup_open));
    await setSetting(db, "controller_name", d.controller_name);
    await setSetting(db, "privacy_email", d.privacy_email);
    await setSetting(db, "audit_retention_days", String(d.audit_retention_days));
    await audit(db, { actorId: a.user.id, action: "editar", resource: "configuracoes_globais" });
    return done("Configurações salvas.");
  });
}
