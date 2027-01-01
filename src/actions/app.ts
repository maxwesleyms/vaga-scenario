"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { condominiums, consents, lgpdRequests, onboarding, releases, spots, users } from "@/db/schema";
import { zonedToUtc } from "@/lib/time";
import * as v from "@/lib/validation";
import { type ActionState, run } from "@/server/action";
import * as admin from "@/server/admin";
import * as auth from "@/server/auth";
import { assertMail, sendMail } from "@/server/email";
import { background } from "@/server/background";
import { randomToken } from "@/server/crypto";
import { DomainError } from "@/server/errors";
import { dispatchEmails, markRead } from "@/server/notifications";
import { rateLimit } from "@/server/rate-limit";
import { cancelRelease, createRelease, rotateLink, updateRelease } from "@/server/releases";
import { holdsSpot, managesRelease } from "@/server/household";
import * as reservations from "@/server/reservations";
import { actionUser, clearChoiceLater, clearFlow, clearSession, clientIp, getCurrent, getFlow, setChoiceLater, setFlow } from "@/server/session";
import { getSettings } from "@/server/settings";
import { chooseSpots } from "@/server/spot-choice";

type S = Promise<ActionState>;
const flush = () => background(() => dispatchEmails(db));
const byId = z.object({ id: v.uuid });
const refresh = () => revalidatePath("/", "layout");

/* ---------- Liberações ---------- */

export async function createReleaseAction(_: ActionState, form: FormData): S {
  return run(z.object({
    spotId: v.uuid, startDate: v.isoDate, startTime: v.hhmm, endDate: v.isoDate, endTime: v.hhmm,
    visibility: z.enum(["link", "community"]).default("link"), notes: v.notes,
  }), form, async (d) => {
    const a = await actionUser();
    const [c] = await db.select({ tz: condominiums.timezone }).from(spots).innerJoin(condominiums, eq(condominiums.id, spots.condominiumId)).where(and(eq(spots.id, d.spotId), holdsSpot(a.user.id)));
    if (!c) throw new DomainError("Esta vaga não é do seu apartamento.");
    const start = zonedToUtc(d.startDate, d.startTime, c.tz), end = zonedToUtc(d.endDate, d.endTime, c.tz);
    if (!start || !end) throw new DomainError("Data ou horário inválido.");
    const r = await createRelease(db, a, { spotId: d.spotId, start, end, visibility: d.visibility, notes: d.notes });
    await flush();
    return { redirect: `/app/liberacoes/${r.id}?nova=1` };
  });
}
export async function updateReleaseAction(_: ActionState, form: FormData): S {
  const date = v.isoDate.optional(), time = v.hhmm.optional();
  return run(byId.extend({ startDate: date, startTime: time, endDate: date, endTime: time, visibility: z.enum(["link", "community"]).default("link"), notes: v.notes }), form, async (d) => {
    const a = await actionUser();
    const [c] = await db.select({ tz: condominiums.timezone }).from(releases).innerJoin(spots, eq(spots.id, releases.spotId)).innerJoin(condominiums, eq(condominiums.id, releases.condominiumId)).where(and(eq(releases.id, d.id), managesRelease(a.user.id)));
    if (!c) throw new DomainError("Liberação não encontrada.");
    let period;
    if (d.startDate && d.startTime && d.endDate && d.endTime) {
      const start = zonedToUtc(d.startDate, d.startTime, c.tz), end = zonedToUtc(d.endDate, d.endTime, c.tz);
      if (!start || !end) throw new DomainError("Data ou horário inválido.");
      period = { start, end };
    }
    await updateRelease(db, a, d.id, { period, visibility: d.visibility, notes: d.notes });
    await flush();
    return { redirect: `/app/liberacoes/${d.id}?alterada=1` };
  });
}
export async function cancelReleaseAction(_: ActionState, form: FormData): S {
  return run(byId, form, async (d) => { await cancelRelease(db, await actionUser(), d.id); await flush(); refresh(); return { message: "Liberação cancelada." }; });
}
export async function rotateLinkAction(_: ActionState, form: FormData): S {
  return run(byId, form, async (d) => { await rotateLink(db, await actionUser(), d.id); refresh(); return { message: "Novo link gerado. O anterior não funciona mais." }; });
}
export async function decideReservationAction(_: ActionState, form: FormData): S {
  return run(byId.extend({ decision: z.enum(["approve", "reject"]) }), form, async (d) => {
    await reservations.decideReservation(db, await actionUser(), d.id, d.decision === "approve"); await flush(); refresh();
    return { message: d.decision === "approve" ? "Utilização aprovada." : "Pedido recusado." };
  });
}
export async function revealContactAction(_: ActionState, form: FormData): S {
  return run(byId, form, async (d) => ({ message: await admin.revealContact(db, await actionUser(), d.id) }));
}
/** Primeira escolha das vagas do apartamento, separadas por vírgula. "none" = o apartamento não tem vaga. */
export async function chooseSpotAction(_: ActionState, form: FormData): S {
  return run(z.object({ apartmentId: v.uuid, spotIds: z.string().regex(/^(none|[0-9a-f-]{36}(,[0-9a-f-]{36}){0,9})$/, "Escolha a vaga"), sure: v.accepted("Confirme para continuar") }), form, async (d) => {
    await chooseSpots(db, await actionUser(), { apartmentId: d.apartmentId, spotIds: d.spotIds === "none" ? [] : d.spotIds.split(",") });
    await clearChoiceLater();
    await flush(); refresh();
    return { redirect: d.spotIds === "none" ? "/app" : "/app?vaga=ok" };
  });
}
export async function postponeChoiceAction(): Promise<void> {
  await actionUser(); await setChoiceLater(); redirect("/app");
}

/* ---------- Reserva (visitante ou morador) ---------- */

const reserveFields = z.object({
  name: v.name, contact: v.contact, plate: v.plate, emailOptIn: v.checkbox, rulesVersion: z.coerce.number().int(),
  accept: v.accepted("Leia e aceite as regras para confirmar"),
});
export async function reserveByLinkAction(_: ActionState, form: FormData): S {
  return run(reserveFields.extend({ token: z.string().min(20).max(100), useAccount: v.checkbox }), form, async (d) => {
    await rateLimit(db, "reservar", await clientIp(), 20, 3600);
    const r = await reservations.reserve(db, {
      via: { token: d.token }, access: d.useAccount ? await getCurrent() : null, name: d.name, contact: d.contact.value, contactKind: d.contact.kind,
      plate: d.plate, emailOptIn: d.emailOptIn, rulesVersion: d.rulesVersion,
    });
    await flush();
    return { redirect: `/r/${r.token}?nova=1` };
  });
}
export async function reserveCommunityAction(_: ActionState, form: FormData): S {
  return run(z.object({ releaseId: v.uuid, plate: v.plate, rulesVersion: z.coerce.number().int(), accept: v.accepted("Leia e aceite as regras para confirmar") }), form, async (d) => {
    const a = await actionUser();
    const r = await reservations.reserve(db, {
      via: { releaseId: d.releaseId, access: a }, name: a.user.name, contact: a.user.email, contactKind: "email", plate: d.plate,
      emailOptIn: a.user.emailNotifications, rulesVersion: d.rulesVersion,
    });
    await flush();
    return { redirect: `/r/${r.token}?nova=1` };
  });
}

/** Autoriza por link da reserva (visitante) ou pela conta conectada. */
const target = z.object({ id: v.uuid, token: z.string().max(100).optional() });
const guestAuth = async (token?: string) => (token ? { token } : { access: await actionUser() });

export async function cancelReservationAction(_: ActionState, form: FormData): S {
  return run(target, form, async (d) => { await reservations.cancelReservation(db, d.id, await guestAuth(d.token)); await flush(); refresh(); return { message: "Reserva cancelada." }; });
}
const rater = async (d: { rater: "guest" | "owner"; token?: string }) =>
  d.rater === "guest" && d.token ? { rater: "guest" as const, token: d.token } : { rater: d.rater, access: await actionUser() };

export async function rateAction(_: ActionState, form: FormData): S {
  return run(target.extend({ rater: z.enum(["guest", "owner"]), score: z.coerce.number({ error: "Escolha de 1 a 5 estrelas" }).int().min(1, "Escolha de 1 a 5 estrelas").max(5), comment: v.notes }), form, async (d) => {
    await reservations.submitRating(db, d.id, await rater(d), d.score, d.comment); await flush(); refresh();
    return { message: "Obrigado pela avaliação!" };
  });
}
export async function postponeRatingAction(_: ActionState, form: FormData): S {
  return run(target.extend({ rater: z.enum(["guest", "owner"]), state: z.enum(["later", "dismissed"]) }), form, async (d) => {
    await reservations.postponeRating(db, d.id, await rater(d), d.state); refresh();
    return { message: d.state === "later" ? "Tudo bem, a avaliação fica disponível aqui." : "Tudo bem, não vamos perguntar de novo." };
  });
}

/* ---------- Conta ---------- */

export async function markReadAction(_: ActionState): S {
  void _;
  const a = await actionUser(); await markRead(db, a.user.id); refresh();
  return { ok: true, message: "Notificações marcadas como lidas.", at: Date.now() };
}
export async function profileAction(_: ActionState, form: FormData): S {
  return run(z.object({ name: v.name, emailNotifications: v.checkbox }), form, async (d) => {
    const a = await actionUser();
    await db.update(users).set({ name: d.name, emailNotifications: d.emailNotifications }).where(eq(users.id, a.user.id));
    if (d.emailNotifications !== a.user.emailNotifications)
      await db.insert(consents).values({ userId: a.user.id, kind: "email", version: "1", granted: d.emailNotifications });
    refresh(); return { message: "Dados atualizados." };
  });
}
export async function addUnitAction(_: ActionState, form: FormData): S {
  return run(z.object({ condominiumId: v.uuid, blockId: v.uuid, apartment: v.shortText("o apartamento", 20) }), form, async (d) => {
    const a = await actionUser();
    await rateLimit(db, "unidade", a.user.id, 10, 3600);
    const apt = await auth.findApartment(db, d.condominiumId, d.blockId, d.apartment);
    await admin.addMembership(db, a.user.id, apt.id, apt.condominiumId); refresh();
    return { message: "Pedido enviado à administração." };
  });
}
export async function revokeSessionAction(_: ActionState, form: FormData): S {
  return run(z.object({ id: v.optionalUuid }), form, async (d) => {
    const a = await actionUser();
    await auth.revokeSessions(db, a.user.id, d.id ? { only: d.id } : { except: a.sessionId }); refresh();
    return { message: "Sessão encerrada." };
  });
}
export async function startPasswordAction(_: ActionState, form: FormData): S {
  return run(z.object({ currentPassword: z.string().min(1, "Informe a senha atual") }).and(v.newPassword), form, async (d) => {
    const a = await actionUser();
    await setFlow(await auth.startSensitive(db, a.user.id, d.currentPassword, { kind: "password", newPassword: d.password }));
    return { redirect: "/app/conta/confirmar?tipo=password" };
  });
}
export async function startEmailAction(_: ActionState, form: FormData): S {
  return run(z.object({ currentPassword: z.string().min(1, "Informe a senha atual"), email: v.email }), form, async (d) => {
    const a = await actionUser();
    await setFlow(await auth.startSensitive(db, a.user.id, d.currentPassword, { kind: "email", email: d.email }));
    return { redirect: "/app/conta/confirmar?tipo=email" };
  });
}
export async function startDeleteAction(_: ActionState, form: FormData): S {
  return run(z.object({ currentPassword: z.string().min(1, "Informe a senha atual") }), form, async (d) => {
    const a = await actionUser();
    await setFlow(await auth.startSensitive(db, a.user.id, d.currentPassword, { kind: "delete" }));
    return { redirect: "/app/conta/confirmar?tipo=delete" };
  });
}
export async function confirmSensitiveAction(_: ActionState, form: FormData): S {
  return run(z.object({ code: v.code, purpose: z.enum(["password", "email", "delete"]) }), form, async (d) => {
    const a = await actionUser();
    if (d.purpose === "delete") {
      const c = await auth.consumeChallenge(db, await getFlow(), "delete", d.code);
      if (c.userId !== a.user.id) throw new DomainError("Código inválido.");
      await admin.anonymizeUser(db, a.user.id);
      await clearFlow(); await clearSession();
      return { redirect: "/entrar?ok=excluida" };
    }
    await auth.finishSensitive(db, a.user.id, a.sessionId, await getFlow(), d.purpose, d.code);
    await clearFlow();
    return { redirect: "/app/conta?ok=1" };
  });
}

export async function finishTutorialAction(profile: string): Promise<void> {
  const a = await getCurrent();
  if (a && /^(morador|admin)$/.test(profile)) await db.insert(onboarding).values({ userId: a.user.id, profile }).onConflictDoNothing();
}

/* ---------- LGPD ---------- */

export async function lgpdRequestAction(_: ActionState, form: FormData): S {
  return run(z.object({
    name: v.name, email: v.email, kind: z.enum(["acesso", "correcao", "exclusao", "portabilidade", "revogacao", "informacao"], { error: "Escolha o tipo" }),
    message: z.string().trim().min(10, "Descreva seu pedido").max(2000),
  }), form, async (d) => {
    await rateLimit(db, "lgpd", await clientIp(), 5, 3600);
    const protocol = `LGPD-${new Date().getFullYear()}-${randomToken().replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase()}`;
    await db.insert(lgpdRequests).values({ ...d, protocol });
    const { privacy_email } = await getSettings(db);
    await background(async () => {
      assertMail();
      await sendMail({ to: d.email, subject: `Protocolo ${protocol}`, heading: "Recebemos sua solicitação", lines: [`Protocolo: ${protocol}`, "Podemos pedir uma confirmação de identidade antes de responder."] });
      if (privacy_email) await sendMail({ to: privacy_email, subject: `Nova solicitação ${protocol}`, heading: "Nova solicitação de titular", lines: [`Protocolo: ${protocol}`, "Consulte os detalhes no painel administrativo."] });
    });
    return { message: `Solicitação registrada. Guarde o protocolo ${protocol}.` };
  });
}
