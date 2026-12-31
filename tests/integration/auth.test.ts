import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { access, db, makeCondo, outbox, resetDb } from "./helpers";
import { challenges, invites, memberships, sessions, users } from "@/db/schema";
import * as auth from "@/server/auth";
import { decideMembership } from "@/server/admin";

const lastCode = (to: string) => outbox.findLast((m) => m.to === to && m.code)!.code!;
const lastLink = (to: string) => outbox.findLast((m) => m.to === to && m.action)!.action!.url.split("/").at(-1)!;
const PASS = "Garagem#Segura27";
let c: Awaited<ReturnType<typeof makeCondo>>;
const signup = (email: string) => auth.startSignup(db, { name: "Ana Souza", email, condominiumId: c.condo.id, blockId: c.block.id, apartment: "101", password: PASS });

beforeAll(async () => { await resetDb(); c = await makeCondo("Alfa"); });

describe("cadastro e verificação de e-mail", () => {
  it("cria a conta somente após o código, com vínculo pendente e senha Argon2id", async () => {
    const id = await signup("ana@exemplo.com");
    expect(await db.$count(users, eq(users.email, "ana@exemplo.com"))).toBe(0);
    const u = await auth.finishSignup(db, id, lastCode("ana@exemplo.com"));
    expect(u.passwordHash).toMatch(/^\$argon2id\$/);
    const [m] = await db.select().from(memberships).where(eq(memberships.userId, u.id));
    expect(m!.status).toBe("pending");
    expect((await access(u.id)).byCondo.size).toBe(0);
    await decideMembership(db, c.manager, m!.id, true);
    expect((await access(u.id)).byCondo.get(c.condo.id)!.has("liberacoes.criar")).toBe(true);
  });
  it("não guarda código em texto puro e apaga o payload após o uso", async () => {
    const id = await signup("hash@exemplo.com");
    const [row] = await db.select().from(challenges).where(eq(challenges.id, id));
    expect(JSON.stringify(row)).not.toContain(lastCode("hash@exemplo.com"));
    await auth.finishSignup(db, id, lastCode("hash@exemplo.com"));
    expect((await db.select().from(challenges).where(eq(challenges.id, id)))[0]!.payload).toEqual({});
  });
  it("recusa código reutilizado e código expirado", async () => {
    const id = await signup("uso@exemplo.com");
    await auth.finishSignup(db, id, lastCode("uso@exemplo.com"));
    await expect(auth.finishSignup(db, id, lastCode("uso@exemplo.com"))).rejects.toThrow(/inválido ou expirado/);
    const id2 = await signup("exp@exemplo.com");
    const [row] = await db.select({ min: sql<number>`extract(epoch from expires_at - created_at) / 60` }).from(challenges).where(eq(challenges.id, id2));
    expect(Math.round(Number(row!.min))).toBe(10);
    await db.update(challenges).set({ expiresAt: sql`now() - interval '1 second'` }).where(eq(challenges.id, id2));
    await expect(auth.finishSignup(db, id2, lastCode("exp@exemplo.com"))).rejects.toThrow(/inválido ou expirado/);
  });
  it("bloqueia após 5 tentativas, mesmo com o código certo", async () => {
    const id = await signup("forca@exemplo.com");
    const good = lastCode("forca@exemplo.com"), bad = good === "000000" ? "000001" : "000000";
    for (let i = 0; i < 5; i++) await expect(auth.finishSignup(db, id, bad)).rejects.toThrow();
    await expect(auth.finishSignup(db, id, good)).rejects.toThrow(/inválido ou expirado/);
  });
  it("só um de vários envios simultâneos do mesmo código é aceito", async () => {
    const id = await signup("paralelo@exemplo.com");
    const code = lastCode("paralelo@exemplo.com");
    const r = await Promise.allSettled([1, 2, 3, 4].map(() => auth.finishSignup(db, id, code)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });
  it("não revela que o e-mail já existe: mesma resposta, aviso só na caixa do dono", async () => {
    expect(await signup("ana@exemplo.com")).toMatch(/^[0-9a-f-]{36}$/);
    const mail = outbox.at(-1)!;
    expect(mail.code).toBeUndefined();
    expect(mail.heading).toMatch(/já tem uma conta/);
  });
  it("limita pedidos de código por e-mail", async () => {
    for (let i = 0; i < 5; i++) await signup("abuso@exemplo.com");
    await expect(signup("abuso@exemplo.com")).rejects.toThrow(/Muitas tentativas/);
  });
});

describe("login, sessão e senha", () => {
  it("autentica, guarda só o hash do token e permite revogar", async () => {
    const u = await auth.login(db, "ana@exemplo.com", PASS, "1.1.1.1");
    const s = await auth.createSession(db, u.id, true, "teste");
    const [row] = await db.select().from(sessions).where(eq(sessions.userId, u.id));
    expect(row!.tokenHash).not.toBe(s.token);
    expect((await auth.findSession(db, s.token))!.userId).toBe(u.id);
    await auth.revokeSessions(db, u.id);
    expect(await auth.findSession(db, s.token)).toBeNull();
  });
  it("usa a mesma mensagem para senha errada e conta inexistente, e limita tentativas", async () => {
    const msg = "E-mail ou senha incorretos.";
    await expect(auth.login(db, "ana@exemplo.com", "errada", "2.2.2.2")).rejects.toThrow(msg);
    await expect(auth.login(db, "ninguem@exemplo.com", "errada", "2.2.2.2")).rejects.toThrow(msg);
    for (let i = 0; i < 7; i++) await auth.login(db, "ana@exemplo.com", "errada", "2.2.2.2").catch(() => {});
    await expect(auth.login(db, "ana@exemplo.com", PASS, "2.2.2.2")).rejects.toThrow(/Muitas tentativas/);
  });
  it("recupera a senha, encerra sessões e ignora e-mail desconhecido em silêncio", async () => {
    const u = await auth.login(db, "ana@exemplo.com", PASS, "3.3.3.3");
    const s = await auth.createSession(db, u.id, false, "teste");
    const id = await auth.startReset(db, "ana@exemplo.com");
    await auth.finishReset(db, id, lastCode("ana@exemplo.com"), "Outra#Senha2027");
    expect(await auth.findSession(db, s.token)).toBeNull();
    await auth.login(db, "ana@exemplo.com", "Outra#Senha2027", "3.3.3.3");
    const before = outbox.length;
    expect(await auth.startReset(db, "fantasma@exemplo.com")).toBeTruthy();
    expect(outbox.length).toBe(before);
  });
  it("alteração sensível exige a senha atual e o código no e-mail", async () => {
    const [u] = await db.select().from(users).where(eq(users.email, "ana@exemplo.com"));
    await expect(auth.startSensitive(db, u!.id, "errada", { kind: "email", email: "nova@exemplo.com" })).rejects.toThrow(/Senha atual/);
    const id = await auth.startSensitive(db, u!.id, "Outra#Senha2027", { kind: "email", email: "nova@exemplo.com" });
    await auth.finishSensitive(db, u!.id, crypto.randomUUID(), id, "email", lastCode("nova@exemplo.com"));
    expect((await db.select().from(users).where(eq(users.id, u!.id)))[0]!.email).toBe("nova@exemplo.com");
  });
});

describe("primeiro acesso do superadministrador", () => {
  it("convida só o e-mail configurado, exige código e define a senha; depois não repete", async () => {
    await auth.firstAccess(db, "intruso@exemplo.com");
    expect(await db.$count(invites)).toBe(0);
    await auth.firstAccess(db, "suporte@onevolt.com.br");
    const token = lastLink("suporte@onevolt.com.br");
    expect((await db.select().from(invites))[0]!.tokenHash).not.toBe(token);
    const id = await auth.startInvite(db, token);
    await auth.finishInvite(db, id, token, lastCode("suporte@onevolt.com.br"), "Suporte", PASS);
    const u = await auth.login(db, "suporte@onevolt.com.br", PASS, "4.4.4.4");
    expect((await access(u.id)).superadmin).toBe(true);
    await expect(auth.startInvite(db, token)).rejects.toThrow(/Convite inválido/);
    await auth.firstAccess(db, "suporte@onevolt.com.br");
    expect(await db.$count(invites)).toBe(1);
  });
});
