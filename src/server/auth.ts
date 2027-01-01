import { and, eq, gt, isNull, lt, ne, sql } from "drizzle-orm";
import type { Conn, Db } from "@/db";
import {
  apartments, blocks, challenges, type ChallengePurpose, condominiums, consents, invites, memberships, roles, sessions, userRoles, users,
} from "@/db/schema";
import { LEGAL_VERSION } from "@/lib/legal";
import { audit } from "./audit";
import { background } from "./background";
import { checkPassword, hashPassword, hashToken, randomCode, randomToken, safeEqual } from "./crypto";
import { appUrl, assertMail, type Mail, sendMail } from "./email";
import { DomainError } from "./errors";
import { notifyUser } from "./notifications";
import { rateLimit } from "./rate-limit";
import { getSettings } from "./settings";
import { adoptApartmentSpots } from "./spot-choice";

export const CODE_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
const BAD_CODE = "Código inválido ou expirado. Confira o número ou peça um novo código.";

/* ---------- Códigos de verificação ---------- */

const PURPOSE_TEXT: Record<ChallengePurpose, string> = {
  signup: "concluir seu cadastro", invite: "ativar seu acesso", reset: "criar uma nova senha",
  password: "alterar sua senha", email: "confirmar seu novo e-mail", delete: "excluir sua conta",
};

export async function createChallenge(
  db: Conn,
  o: { email: string; purpose: ChallengePurpose; userId?: string; payload?: Record<string, string>; decoy?: boolean; insteadMail?: Omit<Mail, "to"> },
) {
  assertMail();
  await rateLimit(db, "codigo-email", `${o.purpose}:${o.email}`, 5, 3600);
  await db.update(challenges).set({ consumedAt: sql`now()` })
    .where(and(eq(challenges.email, o.email), eq(challenges.purpose, o.purpose), isNull(challenges.consumedAt)));
  const code = randomCode();
  const id = crypto.randomUUID();
  await db.insert(challenges).values({
    id, email: o.email, userId: o.userId, purpose: o.purpose, payload: o.payload ?? {},
    codeHash: o.decoy ? null : hashToken(`${id}:${code}`),
    expiresAt: sql`now() + make_interval(mins => ${CODE_MINUTES})` as never,
  });
  if (!o.decoy)
    await background(() => sendMail({
      to: o.email, subject: `${code} é seu código do Vagas OneVolt`, heading: `Use este código para ${PURPOSE_TEXT[o.purpose]}`,
      code, lines: [`Ele vale por ${CODE_MINUTES} minutos e só pode ser usado uma vez.`, "Se não foi você que pediu, ignore este e-mail. Nunca compartilhe o código."],
    }));
  else if (o.insteadMail) await background(() => sendMail({ to: o.email, ...o.insteadMail! }));
  return id;
}

/** Conta a tentativa antes de comparar e consome de forma atômica (uso único). */
export async function consumeChallenge(db: Db, id: string | undefined, purpose: ChallengePurpose, code: string) {
  if (!id) throw new DomainError("Sua verificação expirou. Comece novamente.");
  const valid = and(
    eq(challenges.id, id), eq(challenges.purpose, purpose), isNull(challenges.consumedAt), gt(challenges.expiresAt, sql`now()`),
  );
  const [c] = await db.update(challenges).set({ attempts: sql`${challenges.attempts} + 1` })
    .where(and(valid, lt(challenges.attempts, MAX_ATTEMPTS))).returning();
  if (!c?.codeHash || !safeEqual(c.codeHash, hashToken(`${id}:${code}`))) throw new DomainError(BAD_CODE, { code: BAD_CODE });
  const [used] = await db.update(challenges).set({ consumedAt: sql`now()`, payload: {} })
    .where(and(eq(challenges.id, id), isNull(challenges.consumedAt))).returning({ id: challenges.id });
  if (!used) throw new DomainError(BAD_CODE);
  return c;
}

/* ---------- Sessões ---------- */

export async function createSession(db: Conn, userId: string, trusted: boolean, device: string) {
  const token = randomToken();
  const hours = trusted ? 24 * 30 : 12;
  const expiresAt = new Date(Date.now() + hours * 3_600_000);
  await db.insert(sessions).values({ userId, tokenHash: hashToken(token), trusted, device, expiresAt });
  await db.update(users).set({ lastLoginAt: sql`now()` }).where(eq(users.id, userId));
  return { token, expiresAt, trusted };
}

export async function findSession(db: Conn, token: string) {
  const [s] = await db.select({ id: sessions.id, userId: sessions.userId, lastSeenAt: sessions.lastSeenAt }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), isNull(sessions.revokedAt), gt(sessions.expiresAt, sql`now()`), eq(users.status, "active")));
  if (s && Date.now() - s.lastSeenAt.getTime() > 600_000)
    await db.update(sessions).set({ lastSeenAt: sql`now()` }).where(eq(sessions.id, s.id));
  return s ?? null;
}

export async function revokeSessions(db: Conn, userId: string, o: { only?: string; except?: string } = {}) {
  await db.update(sessions).set({ revokedAt: sql`now()` }).where(and(
    eq(sessions.userId, userId), isNull(sessions.revokedAt),
    o.only ? eq(sessions.id, o.only) : undefined, o.except ? ne(sessions.id, o.except) : undefined,
  ));
}

export async function login(db: Db, email: string, password: string, ip: string) {
  await rateLimit(db, "login-ip", ip, 30, 900);
  await rateLimit(db, "login-conta", `${email}|${ip}`, 8, 900);
  await rateLimit(db, "login-global", email, 40, 3600);
  const [u] = await db.select().from(users).where(eq(users.email, email));
  const ok = await checkPassword(u?.status === "active" ? u.passwordHash : undefined, password);
  if (!ok || !u) {
    await audit(db, { actorId: u?.id, action: "login_falhou", resource: "sessao" });
    throw new DomainError("E-mail ou senha incorretos.");
  }
  await audit(db, { actorId: u.id, action: "login", resource: "sessao" });
  return u;
}

/* ---------- Cadastro ---------- */

export type SignupInput = { name: string; email: string; condominiumId: string; blockId: string; apartment: string; password: string };

export async function findApartment(db: Conn, condominiumId: string, blockId: string, number: string) {
  const [apt] = await db.select({ id: apartments.id, condominiumId: apartments.condominiumId, number: apartments.number, block: blocks.name })
    .from(apartments).innerJoin(blocks, eq(blocks.id, apartments.blockId)).innerJoin(condominiums, eq(condominiums.id, apartments.condominiumId))
    .where(and(eq(apartments.condominiumId, condominiumId), eq(apartments.blockId, blockId),
      eq(sql`lower(${apartments.number})`, number.trim().toLowerCase()), eq(condominiums.active, true)));
  if (!apt) throw new DomainError("Apartamento não localizado neste bloco. Confira o número ou fale com a administração.", { apartment: "Apartamento não localizado" });
  return apt;
}

/** A conta só é criada depois do código: ninguém reserva o e-mail de outra pessoa. */
export async function startSignup(db: Db, input: SignupInput) {
  if ((await getSettings(db)).signup_open !== "true") throw new DomainError("O cadastro está fechado no momento. Peça um convite à administração.");
  const apt = await findApartment(db, input.condominiumId, input.blockId, input.apartment);
  const passwordHash = await hashPassword(input.password);
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email));
  return createChallenge(db, {
    email: input.email, purpose: "signup", decoy: Boolean(existing),
    payload: { name: input.name, passwordHash, apartmentId: apt.id, condominiumId: apt.condominiumId },
    insteadMail: {
      subject: "Você já tem conta no Vagas OneVolt", heading: "Você já tem uma conta",
      lines: ["Recebemos um pedido de cadastro com este e-mail, mas ele já está em uso.", "Entre com sua senha ou crie uma nova, se tiver esquecido."],
      action: { label: "Entrar", url: `${appUrl()}/entrar` },
    },
  });
}

async function recordLegalConsents(db: Conn, userId: string) {
  await db.insert(consents).values((["terms", "privacy"] as const).map((kind) => ({ userId, kind, version: LEGAL_VERSION, granted: true })));
}

export async function finishSignup(db: Db, challengeId: string | undefined, code: string) {
  const c = await consumeChallenge(db, challengeId, "signup", code);
  return db.transaction(async (tx) => {
    const [u] = await tx.insert(users).values({ name: c.payload.name!, email: c.email, passwordHash: c.payload.passwordHash! }).onConflictDoNothing().returning();
    if (!u) throw new DomainError("Este e-mail já possui conta. Entre com sua senha.");
    await recordLegalConsents(tx, u.id);
    await requestMembership(tx, u.id, c.payload.apartmentId!, c.payload.condominiumId!);
    await audit(tx, { actorId: u.id, condominiumId: c.payload.condominiumId, action: "cadastrar", resource: "usuario", resourceId: u.id });
    return u;
  });
}

export async function requestMembership(tx: Conn, userId: string, apartmentId: string, condominiumId: string) {
  const [m] = await tx.insert(memberships).values({ userId, apartmentId, condominiumId }).onConflictDoUpdate({
    target: [memberships.userId, memberships.apartmentId], set: { status: "pending" }, setWhere: eq(memberships.status, "rejected"),
  }).returning();
  if (!m) throw new DomainError("Você já possui vínculo ou pedido para esta unidade.");
  const admins = await tx.select({ id: userRoles.userId }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId))
    .where(and(eq(userRoles.condominiumId, condominiumId), eq(roles.key, "admin_condominio")));
  for (const a of admins)
    await notifyUser(tx, a.id, { type: "aprovacao", title: "Novo morador aguardando autorização", href: "/admin/usuarios", dedupeKey: `membro:${m.id}:${a.id}:${Date.now()}` });
}

/* ---------- Convite e primeiro acesso ---------- */

export async function issueInvite(
  db: Db, o: { email: string; name: string; roleId: string; condominiumId?: string | null; apartmentId?: string | null; createdBy?: string | null },
) {
  assertMail();
  const token = randomToken();
  const invite = await db.transaction(async (tx) => {
    await tx.update(invites).set({ revokedAt: sql`now()` }).where(and(
      eq(invites.email, o.email), eq(invites.roleId, o.roleId), isNull(invites.usedAt), isNull(invites.revokedAt),
      o.condominiumId ? eq(invites.condominiumId, o.condominiumId) : isNull(invites.condominiumId),
    ));
    const [row] = await tx.insert(invites).values({ ...o, tokenHash: hashToken(token), expiresAt: sql`now() + interval '72 hours'` as never }).returning();
    return row!;
  });
  await background(() => sendMail({
    to: o.email, subject: "Seu convite para o Vagas OneVolt", heading: `Olá, ${o.name}! Seu acesso está pronto para ser ativado`,
    lines: ["Abra o link para confirmar seu e-mail e definir sua senha.", "O convite vale por 72 horas e só pode ser usado uma vez."],
    action: { label: "Ativar meu acesso", url: `${appUrl()}/ativar/${token}` },
  }));
  return invite;
}

export async function findInvite(db: Conn, token: string) {
  const [i] = await db.select({ invite: invites, role: roles.name, condominium: condominiums.name, condominiumId: condominiums.id, logoVersion: condominiums.logoVersion }).from(invites)
    .innerJoin(roles, eq(roles.id, invites.roleId)).leftJoin(condominiums, eq(condominiums.id, invites.condominiumId))
    .where(and(eq(invites.tokenHash, hashToken(token)), isNull(invites.usedAt), isNull(invites.revokedAt), gt(invites.expiresAt, sql`now()`)));
  return i ?? null;
}

/**
 * Primeiro acesso sem senha padrão: se não há superadministrador, um convite é
 * enviado exclusivamente à caixa de SUPERADMIN_EMAIL. Resposta sempre genérica.
 */
export async function firstAccess(db: Db, email: string) {
  assertMail();
  await rateLimit(db, "primeiro-acesso", email, 3, 3600);
  if (email === process.env.SUPERADMIN_EMAIL?.toLowerCase()) {
    const [sa] = await db.select().from(roles).where(eq(roles.key, "superadmin"));
    const [holder] = await db.select({ id: userRoles.id }).from(userRoles).where(eq(userRoles.roleId, sa!.id)).limit(1);
    if (!holder) await issueInvite(db, { email, name: "Administrador", roleId: sa!.id });
    return;
  }
  const [open] = await db.select().from(invites).where(and(eq(invites.email, email), isNull(invites.usedAt), isNull(invites.revokedAt))).limit(1);
  if (open) await issueInvite(db, { email, name: open.name, roleId: open.roleId, condominiumId: open.condominiumId, apartmentId: open.apartmentId, createdBy: open.createdBy });
}

export async function startInvite(db: Db, token: string) {
  const i = await findInvite(db, token);
  if (!i) throw new DomainError("Convite inválido, já utilizado ou expirado. Solicite um novo.");
  return createChallenge(db, { email: i.invite.email, purpose: "invite", payload: { inviteId: i.invite.id } });
}

export async function finishInvite(db: Db, challengeId: string | undefined, token: string, code: string, name: string, password: string) {
  const c = await consumeChallenge(db, challengeId, "invite", code);
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [i] = await tx.update(invites).set({ usedAt: sql`now()` }).where(and(
      eq(invites.id, c.payload.inviteId!), eq(invites.tokenHash, hashToken(token)),
      isNull(invites.usedAt), isNull(invites.revokedAt), gt(invites.expiresAt, sql`now()`),
    )).returning();
    if (!i || i.email !== c.email) throw new DomainError("Convite inválido, já utilizado ou expirado. Solicite um novo.");
    const [prev] = await tx.select().from(users).where(eq(users.email, i.email));
    if (prev?.status === "suspended") throw new DomainError("Esta conta está desativada. Fale com o suporte.");
    let user = prev;
    if (prev) {
      // Quem prova controle do e-mail define a senha; sessões antigas caem.
      await tx.update(users).set({ name, passwordHash }).where(eq(users.id, prev.id));
      await revokeSessions(tx, prev.id);
    } else {
      [user] = await tx.insert(users).values({ name, email: i.email, passwordHash }).returning();
      await recordLegalConsents(tx, user!.id);
    }
    await tx.insert(userRoles).values({ userId: user!.id, roleId: i.roleId, condominiumId: i.condominiumId }).onConflictDoNothing();
    if (i.apartmentId && i.condominiumId) {
      await tx.insert(memberships).values({ userId: user!.id, condominiumId: i.condominiumId, apartmentId: i.apartmentId, status: "active", decidedBy: i.createdBy, decidedAt: sql`now()` as never })
        .onConflictDoUpdate({ target: [memberships.userId, memberships.apartmentId], set: { status: "active" } });
      await adoptApartmentSpots(tx, user!.id, i.apartmentId);
    }
    await audit(tx, { actorId: user!.id, condominiumId: i.condominiumId, action: "ativar_convite", resource: "usuario", resourceId: user!.id });
    return user!;
  });
}

/* ---------- Senha, e-mail e exclusão ---------- */

export async function startReset(db: Db, email: string) {
  const [u] = await db.select().from(users).where(and(eq(users.email, email), eq(users.status, "active")));
  return createChallenge(db, { email, userId: u?.id, purpose: "reset", decoy: !u });
}

export async function finishReset(db: Db, challengeId: string | undefined, code: string, password: string) {
  const c = await consumeChallenge(db, challengeId, "reset", code);
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ passwordHash }).where(and(eq(users.id, c.userId!), eq(users.status, "active")));
    await revokeSessions(tx, c.userId!);
    await audit(tx, { actorId: c.userId, action: "redefinir_senha", resource: "usuario", resourceId: c.userId! });
  });
}

/** Alterações sensíveis: exigem senha atual e código no e-mail. */
export async function startSensitive(
  db: Db, userId: string, password: string, change: { kind: "password"; newPassword: string } | { kind: "email"; email: string } | { kind: "delete" },
) {
  await rateLimit(db, "sensivel", userId, 10, 3600);
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u || !(await checkPassword(u.passwordHash, password))) throw new DomainError("Senha atual incorreta.", { currentPassword: "Senha atual incorreta" });
  if (change.kind === "password")
    return createChallenge(db, { email: u.email, userId, purpose: "password", payload: { passwordHash: await hashPassword(change.newPassword) } });
  if (change.kind === "delete") return createChallenge(db, { email: u.email, userId, purpose: "delete" });
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, change.email));
  return createChallenge(db, { email: change.email, userId, purpose: "email", decoy: Boolean(taken) });
}

export async function finishSensitive(db: Db, userId: string, sessionId: string, challengeId: string | undefined, purpose: "password" | "email", code: string) {
  const c = await consumeChallenge(db, challengeId, purpose, code);
  if (c.userId !== userId) throw new DomainError(BAD_CODE);
  const [before] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId));
  await db.transaction(async (tx) => {
    if (purpose === "password") await tx.update(users).set({ passwordHash: c.payload.passwordHash! }).where(eq(users.id, userId));
    else await tx.update(users).set({ email: c.email }).where(eq(users.id, userId));
    await revokeSessions(tx, userId, { except: sessionId });
    await audit(tx, { actorId: userId, action: purpose === "password" ? "alterar_senha" : "alterar_email", resource: "usuario", resourceId: userId });
  });
  await background(() => sendMail({
    to: before!.email, subject: "Alteração na sua conta do Vagas OneVolt", heading: purpose === "password" ? "Sua senha foi alterada" : "O e-mail da sua conta foi alterado",
    lines: ["Encerramos as outras sessões abertas.", "Se não foi você, recupere o acesso e fale com o suporte."],
  }));
}
