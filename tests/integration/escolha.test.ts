import { readFileSync } from "node:fs";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { access, db, hours, makeCondo, makeUser, resetDb } from "./helpers";
import { apartments, auditLogs, memberships, notifications, onboarding, releases, spots, userRoles } from "@/db/schema";
import * as admin from "@/server/admin";
import { releaseToken } from "@/server/crypto";
import { cancelRelease, createRelease, updateRelease } from "@/server/releases";
import { cancelReservation, reserve } from "@/server/reservations";
import { choiceSpots, chooseSpots, pendingChoices, reopenChoice } from "@/server/spot-choice";

type C = Awaited<ReturnType<typeof makeCondo>>;
let c: C, other: C;
const resident = async (number: string) => {
  const [apt] = await db.insert(apartments).values({ condominiumId: c.condo.id, blockId: c.block.id, number }).returning();
  const u = await makeUser("morador", c.condo.id, apt!.id);
  return { apt: apt!, a: await access(u.id) };
};
const spot = async (identifier: string) => (await db.select().from(spots).where(and(eq(spots.condominiumId, c.condo.id), eq(spots.identifier, identifier))))[0]!;

beforeAll(async () => {
  await resetDb();
  c = await makeCondo("Um"); other = await makeCondo("Dois");
  await admin.importPlan(db, c.manager, c.condo.id);
});

describe("escolha da vaga pelo morador", () => {
  it("cadastra em lote as vagas de um andar sem planta, sem duplicar", async () => {
    const i = { condominiumId: c.condo.id, numbers: "100-111", prefix: "G-", floor: 2 };
    expect(await admin.addSpots(db, c.manager, i)).toBe(12);
    expect(await admin.addSpots(db, c.manager, i)).toBe(0);
    expect(await spot("G-100")).toMatchObject({ floor: 2, location: "3º piso", plan: null });
    expect(await spot("G-064")).toMatchObject({ floor: 1, size: "M", location: "2º piso, acesso pela rampa" });
    await expect(admin.addSpots(db, other.manager, i)).rejects.toThrow();
    await expect(admin.addSpots(db, c.owner, i)).rejects.toThrow();
  });
  it("liga a vaga ao apartamento e ao morador, uma única vez", async () => {
    const m = await resident("201"), s = await spot("G-070");
    expect((await pendingChoices(db, m.a.user.id)).map((p) => p.number)).toEqual(["201"]);
    await chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds: [s.id] });
    expect(await spot("G-070")).toMatchObject({ apartmentId: m.apt.id, responsibleUserId: m.a.user.id });
    expect(await pendingChoices(db, m.a.user.id)).toEqual([]);
    await expect(chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds: [(await spot("G-071")).id] })).rejects.toThrow(/já foi definida/);
    expect(await db.$count(notifications, and(eq(notifications.userId, c.manager.user.id), eq(notifications.type, "vaga")))).toBe(1);
  });
  it("vizinho do mesmo apartamento não escolhe de novo", async () => {
    const m = await resident("202"), mate = await access((await makeUser("morador", c.condo.id, m.apt.id)).id);
    await chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds: [] });
    expect(await pendingChoices(db, mate.user.id)).toEqual([]);
    await expect(chooseSpots(db, mate, { apartmentId: m.apt.id, spotIds: [(await spot("G-071")).id] })).rejects.toThrow(/já foi definida/);
  });
  it("recusa vaga ocupada, de visitante, PCD, inativa ou de outro condomínio, sem gastar a escolha", async () => {
    const m = await resident("203");
    await db.update(spots).set({ active: false }).where(eq(spots.id, (await spot("G-060")).id));
    for (const id of ["G-025", "G-070", "V-01", "G-011", "G-060"]) await expect(chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds: [(await spot(id)).id] }), id).rejects.toThrow(/disponível/);
    await expect(chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds: [other.spot.id] })).rejects.toThrow(/disponível/);
    expect(await pendingChoices(db, m.a.user.id)).toHaveLength(1);
  });
  it("recusa apartamento alheio e vínculo ainda não autorizado", async () => {
    const m = await resident("204"), s = (await spot("G-072")).id;
    await expect(chooseSpots(db, c.neighbor, { apartmentId: m.apt.id, spotIds: [s] })).rejects.toThrow(/não foi autorizado/);
    await db.update(memberships).set({ status: "pending" }).where(eq(memberships.userId, m.a.user.id));
    expect(await pendingChoices(db, m.a.user.id)).toEqual([]);
    await expect(chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds: [s] })).rejects.toThrow(/não foi autorizado/);
  });
  it("em escolhas simultâneas da mesma vaga, só um apartamento fica com ela", async () => {
    const all = await Promise.all(["301", "302", "303", "304"].map(resident)), s = await spot("G-073");
    const r = await Promise.allSettled(all.map((m) => chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds: [s.id] })));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await db.$count(apartments, and(eq(apartments.condominiumId, c.condo.id), isNotNull(apartments.spotChosenAt)))).toBe(3);
  });
  it("o mapa informa apenas se a vaga está livre", async () => {
    const list = await choiceSpots(db, c.condo.id);
    expect(Object.keys(list[0]!).sort()).toEqual(["floor", "free", "id", "identifier", "location", "plan"]);
    expect(list.find((s) => s.identifier === "G-070")!.free).toBe(false);
    expect(list.find((s) => s.identifier === "G-074")!.free).toBe(true);
  });
  it("só a administração altera ou libera nova escolha", async () => {
    const m = await resident("401"), s = await spot("G-074");
    await chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds: [s.id] });
    await expect(reopenChoice(db, m.a, m.apt.id)).rejects.toThrow();
    await expect(reopenChoice(db, other.manager, m.apt.id)).rejects.toThrow();
    const r = await createRelease(db, m.a, { spotId: s.id, start: hours(1), end: hours(2), visibility: "link", notes: "" });
    await expect(reopenChoice(db, c.manager, m.apt.id)).rejects.toThrow(/liberações abertas/);
    await db.execute(`update releases set status = 'cancelled' where id = '${r.id}'`);
    await reopenChoice(db, c.manager, m.apt.id);
    expect(await spot("G-074")).toMatchObject({ apartmentId: null, responsibleUserId: null });
    expect(await pendingChoices(db, m.a.user.id)).toHaveLength(1);
  });
  it("vaga definida pela administração dispensa a escolha", async () => {
    const [apt] = await db.insert(apartments).values({ condominiumId: c.condo.id, blockId: c.block.id, number: "501" }).returning();
    const s = await spot("G-075");
    const input = { ...s, apartment: "torre a, 501", size: null };
    await expect(admin.saveSpot(db, c.manager, { ...input, apartment: "Torre A, 999" })).rejects.toThrow(/não localizado/);
    await admin.saveSpot(db, c.manager, input);
    const u = await makeUser(undefined, c.condo.id, apt!.id);
    const [link] = await db.update(memberships).set({ status: "pending" }).where(eq(memberships.userId, u.id)).returning();
    await admin.decideMembership(db, c.manager, link!.id, true);
    expect((await spot("G-075")).responsibleUserId).toBe(u.id);
    expect(await pendingChoices(db, u.id)).toEqual([]);
    expect(await db.$count(userRoles, eq(userRoles.userId, u.id))).toBe(1);
  });
  it("com duas vagas por apartamento, exige as duas de uma vez", async () => {
    await admin.saveCondominium(db, c.manager, c.condo.id, { name: c.condo.name, spotsPerApartment: 2 });
    const m = await resident("601"), [x, y, z] = [await spot("G-080"), await spot("G-081"), await spot("G-082")];
    const pick = (spotIds: string[]) => chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds });
    expect((await pendingChoices(db, m.a.user.id))[0]).toMatchObject({ total: 2, linked: 0 });
    for (const ids of [[x.id], [x.id, x.id], [x.id, y.id, z.id]]) await expect(pick(ids)).rejects.toThrow(/as 2 vagas/);
    await expect(pick([x.id, (await spot("G-070")).id])).rejects.toThrow(/disponível/);
    expect((await spot("G-080")).apartmentId).toBeNull();
    await pick([x.id, y.id]);
    expect(await db.$count(spots, and(eq(spots.apartmentId, m.apt.id), eq(spots.responsibleUserId, m.a.user.id)))).toBe(2);
    expect(await pendingChoices(db, m.a.user.id)).toEqual([]);
    await expect(pick([z.id])).rejects.toThrow(/já foi definida/);
  });
  it("a administração define a quantidade por apartamento, e aumentar chama o morador a completar", async () => {
    const m = await resident("602"), set = (n: number | null, who = c.manager) => admin.setSpotCount(db, who, { condominiumId: c.condo.id, blockId: c.block.id, numbers: "602", spotCount: n });
    await expect(set(3, m.a)).rejects.toThrow();
    await expect(set(3, other.manager)).rejects.toThrow();
    await set(0);
    expect(await pendingChoices(db, m.a.user.id)).toEqual([]);
    await set(1);
    await chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds: [(await spot("G-082")).id] });
    expect(await pendingChoices(db, m.a.user.id)).toEqual([]);
    await set(3);
    expect((await pendingChoices(db, m.a.user.id))[0]).toMatchObject({ total: 3, linked: 1 });
    await expect(chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds: [] })).rejects.toThrow(/já tem vaga/);
    await chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds: [(await spot("G-083")).id, (await spot("G-084")).id] });
    expect(await db.$count(spots, eq(spots.apartmentId, m.apt.id))).toBe(3);
    await set(null);
    expect(await pendingChoices(db, m.a.user.id)).toEqual([]);
  });
  it("disputa cruzada de duas vagas não trava nem divide o par", async () => {
    const [p, q] = await Promise.all(["701", "702"].map(resident)), ids = [(await spot("G-085")).id, (await spot("G-086")).id];
    const r = await Promise.allSettled([chooseSpots(db, p!.a, { apartmentId: p!.apt.id, spotIds: ids }), chooseSpots(db, q!.a, { apartmentId: q!.apt.id, spotIds: [...ids].reverse() })]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await spot("G-085")).apartmentId).toBe((await spot("G-086")).apartmentId);
  });
  it("moradores da mesma unidade dividem a vaga; os de outra, não", async () => {
    await admin.saveCondominium(db, c.manager, c.condo.id, { name: c.condo.name, spotsPerApartment: 1 });
    const m = await resident("801"), mate = await access((await makeUser("morador", c.condo.id, m.apt.id)).id), stranger = await resident("802");
    const s = await spot("G-090"), make = (who: typeof mate, from: number) => createRelease(db, who, { spotId: s.id, start: hours(from), end: hours(from + 2), visibility: "community", notes: "" });
    await chooseSpots(db, m.a, { apartmentId: m.apt.id, spotIds: [s.id] });
    const told = (id: string, type: "vaga" | "liberada" | "cancelada") => db.$count(notifications, and(eq(notifications.userId, id), eq(notifications.type, type)));
    expect(await told(mate.user.id, "vaga")).toBe(1);
    await expect(make(stranger.a, 50)).rejects.toThrow(/não é do seu apartamento/);
    const r = await make(mate, 50);
    expect(await told(m.a.user.id, "liberada")).toBe(1);
    await expect(make(m.a, 51)).rejects.toThrow(/já tem uma liberação/);
    await expect(reserve(db, { via: { releaseId: r.id, access: m.a }, name: "Eu", contact: "eu@exemplo.com", contactKind: "email", emailOptIn: false, rulesVersion: c.condo.rulesVersion })).rejects.toThrow(/Esta vaga é sua/);
    // O outro morador altera e cancela; quem não é da unidade, não.
    const edit = (who: typeof mate, from: number, hoursLong = 3) => updateRelease(db, who, r.id, { period: { start: hours(from), end: hours(from + hoursLong) }, visibility: "link", notes: "Portão azul" });
    await expect(edit(stranger.a, 53)).rejects.toThrow(/não encontrada/);
    await edit(m.a, 53);
    expect((await db.select().from(releases).where(eq(releases.id, r.id)))[0]).toMatchObject({ startsAt: hours(53), notes: "Portão azul", visibility: "link", tokenHash: r.tokenHash, createdBy: mate.user.id });
    expect(await told(mate.user.id, "liberada")).toBe(2);
    await expect(edit(m.a, -5)).rejects.toThrow(/passado/);
    await expect(edit(m.a, 53, 100)).rejects.toThrow(/até 72 horas/);
    const clash = await make(mate, 60);
    await expect(edit(m.a, 59)).rejects.toThrow(/já tem uma liberação/);
    await cancelRelease(db, mate, clash.id);
    // Com reserva, o período trava; orientações continuam editáveis.
    const { id: booked } = await reserve(db, { via: { token: releaseToken(r.id, 1) }, name: "Caio", contact: "15988887777", contactKind: "phone", emailOptIn: false, rulesVersion: c.condo.rulesVersion });
    await expect(edit(m.a, 54)).rejects.toThrow(/já reservou/);
    await updateRelease(db, m.a, r.id, { visibility: "link", notes: "Portão verde" });
    expect(await admin.revealContact(db, m.a, booked)).toContain("15988887777");
    await expect(admin.revealContact(db, stranger.a, booked)).rejects.toThrow();
    await expect(cancelReservation(db, booked, { access: stranger.a })).rejects.toThrow();
    await cancelReservation(db, booked, { access: m.a });
    await cancelRelease(db, m.a, r.id);
    await expect(edit(mate, 55)).rejects.toThrow(/encerrada/);
    // A vaga muda de família: a nova não alcança contatos das liberações antigas.
    await db.update(spots).set({ apartmentId: stranger.apt.id }).where(eq(spots.id, s.id));
    await expect(admin.revealContact(db, stranger.a, booked)).rejects.toThrow();
    await db.update(spots).set({ apartmentId: m.apt.id }).where(eq(spots.id, s.id));
    // Quem escolheu sai da unidade: a vaga fica com quem continua nela.
    const leave = async (who: typeof mate) => admin.decideMembership(db, c.manager, (await db.select().from(memberships).where(and(eq(memberships.userId, who.user.id), eq(memberships.apartmentId, m.apt.id))))[0]!.id, false);
    await leave(m.a);
    expect(await spot("G-090")).toMatchObject({ apartmentId: m.apt.id, responsibleUserId: mate.user.id });
    await expect(make(m.a, 60)).rejects.toThrow();
  });
  it("reinício do primeiro acesso reabre a escolha, menos onde há liberação aberta", async () => {
    const a = await resident("901"), b = await resident("902"), [x, y] = [await spot("G-091"), await spot("G-092")];
    await chooseSpots(db, a.a, { apartmentId: a.apt.id, spotIds: [x.id] });
    await chooseSpots(db, b.a, { apartmentId: b.apt.id, spotIds: [y.id] });
    await createRelease(db, b.a, { spotId: y.id, start: hours(5), end: hours(8), visibility: "link", notes: "" });
    await db.insert(onboarding).values({ userId: a.a.user.id, profile: "morador" });
    const before = await db.$count(releases);
    await db.execute(sql.raw(readFileSync("drizzle/0004_reiniciar_primeiro_acesso.sql", "utf8")));
    expect(await spot("G-091")).toMatchObject({ apartmentId: null, responsibleUserId: null });
    expect(await pendingChoices(db, a.a.user.id)).toHaveLength(1);
    expect(await spot("G-092")).toMatchObject({ apartmentId: b.apt.id });
    expect(await pendingChoices(db, b.a.user.id)).toEqual([]);
    expect([await db.$count(onboarding), await db.$count(releases)]).toEqual([0, before]);
    const [log] = await db.select().from(auditLogs).where(and(eq(auditLogs.action, "reiniciar_primeiro_acesso"), eq(auditLogs.resourceId, x.id)));
    expect(log!.meta).toMatchObject({ apartamento: a.apt.id, responsavel: a.a.user.id });
  });
});
