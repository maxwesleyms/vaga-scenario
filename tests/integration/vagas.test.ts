import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db, guest, hours, makeCondo, makeUser, outbox, resetDb, shift } from "./helpers";
import { condominiums, notifications, ratings, releases, reservations, spots } from "@/db/schema";
import { releaseToken, routeToken } from "@/server/crypto";
import { cancelRelease, createRelease, rotateLink } from "@/server/releases";
import { cancelReservation, decideReservation, getInvitation, getReservation, getRoute, reserve, submitRating } from "@/server/reservations";
import { tick } from "@/server/scheduler";

let c: Awaited<ReturnType<typeof makeCondo>>;
let seq = 0;
beforeAll(resetDb);
beforeEach(async () => { c = await makeCondo(`Cond${++seq}`); });
const release = (from = 1, to = 5, over = {}) =>
  createRelease(db, c.owner, { spotId: c.spot.id, start: hours(from), end: hours(to), visibility: "link", notes: "", ...over });
const rule = (r: Partial<typeof condominiums.$inferInsert>) => db.update(condominiums).set(r).where(eq(condominiums.id, c.condo.id));

describe("liberação", () => {
  it("valida ordem, passado, duração, horário permitido e limite", async () => {
    await expect(release(5, 1)).rejects.toThrow(/depois do início/);
    await expect(release(-3, 1)).rejects.toThrow(/passado/);
    await rule({ maxDurationHours: 2 });
    await expect(release(1, 5)).rejects.toThrow(/até 2 horas/);
    await rule({ maxDurationHours: 72, allowedFrom: "00:00", allowedTo: "00:00" });
    await expect(release(1, 5)).rejects.toThrow(/permitidas das/);
    await rule({ allowedTo: "23:59", maxActiveReleases: 1 });
    await release(1, 2);
    await expect(release(3, 4)).rejects.toThrow(/limite de 1/);
  });
  it("só o responsável libera a vaga", async () => {
    await expect(createRelease(db, c.neighbor, { spotId: c.spot.id, start: hours(1), end: hours(2), visibility: "link", notes: "" })).rejects.toThrow(/não é do seu apartamento/);
  });
  it("impede sobreposição mesmo em paralelo e aceita períodos encostados", async () => {
    const r = await Promise.allSettled([release(1, 4), release(2, 5), release(3, 6)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const c2 = await makeCondo(`Enc${seq}`); c = c2;
    await release(1, 2); await release(2, 3);
    expect(await db.$count(releases, eq(releases.spotId, c2.spot.id))).toBe(2);
  });
});

describe("reserva", () => {
  it("20 confirmações simultâneas resultam em exatamente uma reserva", async () => {
    const r = await release();
    const out = await Promise.allSettled(Array.from({ length: 20 }, () => reserve(db, guest(releaseToken(r.id, 1)))));
    expect(out.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await db.$count(reservations, eq(reservations.releaseId, r.id))).toBe(1);
  });
  it("o banco recusa sobreposição mesmo sem passar pela aplicação", async () => {
    const r = await release();
    await reserve(db, guest(releaseToken(r.id, 1)));
    await expect(db.execute(sql`insert into reservations (condominium_id, spot_id, release_id, guest_name, contact_kind, starts_at, ends_at, status, token_hash, rules_version)
      select condominium_id, spot_id, release_id, 'x', 'phone', starts_at, ends_at, 'confirmed', 'outro', 1 from reservations where release_id = ${r.id}`)).rejects.toThrow();
  });
  it("cifra o contato e não expõe o morador na página pública", async () => {
    const r = await release();
    const inv = await getInvitation(db, releaseToken(r.id, 1));
    expect(JSON.stringify({ ...inv, ownerId: undefined })).not.toContain(c.owner.user.email);
    await reserve(db, guest(releaseToken(r.id, 1)));
    const [row] = await db.select().from(reservations).where(eq(reservations.releaseId, r.id));
    expect(row!.guestContact).toMatch(/^v1\./);
    expect(row!.guestContact).not.toContain("999990000");
  });
  it("recusa link trocado, falso, expirado e cancelado", async () => {
    const r = await release();
    await rotateLink(db, c.owner, r.id);
    await expect(reserve(db, guest(releaseToken(r.id, 1)))).rejects.toThrow(/não encontrada/);
    expect(await getInvitation(db, "x".repeat(43))).toBeNull();
    await shift(r.id, 10);
    await expect(reserve(db, guest(releaseToken(r.id, 2)))).rejects.toThrow(/já terminou/);
    const r2 = await release();
    await cancelRelease(db, c.owner, r2.id);
    await expect(reserve(db, guest(releaseToken(r2.id, 1)))).rejects.toThrow(/cancelada/);
  });
  it("exige placa e versão vigente das regras quando configurado", async () => {
    const r = await release();
    await rule({ requirePlate: true });
    await expect(reserve(db, guest(releaseToken(r.id, 1)))).rejects.toThrow(/placa/);
    await rule({ rulesVersion: 2 });
    await expect(reserve(db, guest(releaseToken(r.id, 1), { plate: "ABC1D23" }))).rejects.toThrow(/regras do condomínio mudaram/);
  });
  it("com aprovação obrigatória, só o dono decide", async () => {
    await rule({ requiresApproval: true });
    const r = await release();
    const x = await reserve(db, guest(releaseToken(r.id, 1)));
    expect(x.status).toBe("pending");
    await expect(decideReservation(db, c.neighbor, x.id, true)).rejects.toThrow(/permissão/);
    await decideReservation(db, c.owner, x.id, true);
    expect((await getReservation(db, x.token))!.reservation.status).toBe("confirmed");
  });
  it("cancelamento libera a vaga novamente e exige autorização", async () => {
    const r = await release();
    const x = await reserve(db, guest(releaseToken(r.id, 1)));
    await expect(cancelReservation(db, x.id, { access: c.neighbor })).rejects.toThrow(/permissão/);
    await expect(cancelReservation(db, x.id, { token: "falso" })).rejects.toThrow(/permissão/);
    await cancelReservation(db, x.id, { token: x.token });
    await reserve(db, guest(releaseToken(r.id, 1)));
  });
  it("morador usa vaga do próprio condomínio; não a de outro, nem a sua, nem uma restrita a link", async () => {
    const r = await release(1, 5, { visibility: "community" });
    const other = await makeCondo(`Outro${seq}`);
    const by = (a: typeof c.owner, id = r.id) => reserve(db, { ...guest(""), via: { releaseId: id, access: a } });
    await expect(by(other.neighbor)).rejects.toThrow(/permissão/);
    await expect(by(c.owner)).rejects.toThrow(/Esta vaga é sua/);
    await by(c.neighbor);
    const hidden = await release(6, 7);
    await expect(by(c.neighbor, hidden.id)).rejects.toThrow(/não encontrada/);
  });
  it("o link do caminho não dá acesso à reserva e deixa de valer com ela", async () => {
    const r = await release(), x = await reserve(db, guest(releaseToken(r.id, 1))), token = routeToken(x.id);
    const route = (await getRoute(db, token))!;
    expect(route).toMatchObject({ valid: true, spot: { identifier: c.spot.identifier } });
    expect(JSON.stringify(route)).not.toMatch(/Visita Teste|guest|responsible|token/i);
    for (const bad of [token.slice(0, -1), token.slice(0, 32), `${token}x`, x.token, token.replace(/^./, (ch) => (ch === "a" ? "b" : "a"))]) expect(await getRoute(db, bad)).toBeNull();
    expect(await getReservation(db, token)).toBeNull();
    await expect(cancelReservation(db, x.id, { token })).rejects.toThrow(/permissão/);
    await cancelReservation(db, x.id, { token: x.token });
    expect((await getRoute(db, token))!.valid).toBe(false);
  });
  it("cada pessoa usa uma vaga por vez, com conta ou só pelo contato", async () => {
    const spot = async (n: string) => (await db.insert(spots).values({ condominiumId: c.condo.id, blockId: c.spot.blockId, apartmentId: c.spot.apartmentId, responsibleUserId: c.owner.user.id, identifier: n }).returning())[0]!.id;
    const offer = async (spotId: string, from: number, to: number) => (await release(from, to, { spotId, visibility: "community" })).id;
    const [x, y] = [await spot("L-1"), await spot("L-2")], [a, b, later] = [await offer(x, 1, 5), await offer(y, 4, 8), await offer(x, 5, 6)];
    const by = (who: typeof c.owner, id: string) => reserve(db, { ...guest("", { contact: who.user.email, contactKind: "email" }), via: { releaseId: id, access: who } });
    const visit = (id: string, contact: string) => reserve(db, guest(releaseToken(id, 1), { contact }));
    // Simultâneas: só uma passa. Horários encostados não contam como ao mesmo tempo.
    const out = await Promise.allSettled([by(c.neighbor, a), by(c.neighbor, b)]);
    expect(out.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(String((out.find((r) => r.status === "rejected") as PromiseRejectedResult).reason)).toMatch(/uma vaga por vez/);
    const won = out.find((r) => r.status === "fulfilled") as PromiseFulfilledResult<{ id: string }>, [first, second] = out[0]!.status === "fulfilled" ? [a, b] : [b, a];
    // Nem saindo da conta, com o mesmo e-mail.
    await expect(visit(second, c.neighbor.user.email.toUpperCase())).rejects.toThrow(/uma vaga por vez/);
    await cancelReservation(db, won.value.id, { access: c.neighbor });
    await by(c.neighbor, second);
    await visit(first, "+5515988887777");
    if (second === a) await by(c.neighbor, later);
    const z = await offer(await spot("L-3"), 2, 7);
    for (const contact of ["15988887777", "+55 15 98888-7777"]) await expect(visit(z, contact)).rejects.toThrow(/uma vaga por vez/);
    await visit(z, "+5515977776666");
    // A regra é por condomínio.
    const other = await makeCondo(`Limite${seq}`), r = await createRelease(db, other.owner, { spotId: other.spot.id, start: hours(1), end: hours(8), visibility: "link", notes: "" });
    await visit(r.id, "+5515988887777");
  });
});

describe("rotina programada e avaliação", () => {
  it("avisa início, encerra, pede avaliação e nunca duplica", async () => {
    const r = await release(0.5, 3);
    const x = await reserve(db, guest(releaseToken(r.id, 1), { contact: "visita@exemplo.com", contactKind: "email", emailOptIn: true }));
    outbox.length = 0;
    await tick(db); await Promise.all([tick(db), tick(db)]);
    const kinds = async () => (await db.select().from(notifications).where(eq(notifications.reservationId, x.id))).map((n) => n.type).sort();
    expect(await kinds()).toEqual(["confirmada", "inicio"]);
    expect(outbox.filter((m) => m.to === "visita@exemplo.com")).toHaveLength(2);
    await expect(submitRating(db, x.id, { rater: "guest", token: x.token }, 5, "")).rejects.toThrow(/após o término/);
    await shift(r.id, 4);
    await Promise.all([tick(db), tick(db)]);
    expect(await kinds()).toEqual(["confirmada", "inicio", "termino"]);
    expect((await getReservation(db, x.token))!.reservation.status).toBe("completed");
    await submitRating(db, x.id, { rater: "guest", token: x.token }, 5, "Ótimo");
    await expect(submitRating(db, x.id, { rater: "guest", token: x.token }, 1, "")).rejects.toThrow(/já avaliou/);
    await submitRating(db, x.id, { rater: "owner", access: c.owner }, 4, "");
    await expect(submitRating(db, x.id, { rater: "owner", access: c.neighbor }, 4, "")).rejects.toThrow(/permissão/);
    expect(await db.$count(ratings, eq(ratings.reservationId, x.id))).toBe(2);
  });
  it("anonimiza visitantes após o prazo de retenção", async () => {
    const r = await release(1, 2);
    const x = await reserve(db, guest(releaseToken(r.id, 1)));
    await shift(r.id, 24 * 91);
    await tick(db); await tick(db);
    const row = (await getReservation(db, x.token))!.reservation;
    expect([row.guestName, row.guestContact, row.status]).toEqual(["Visitante", null, "completed"]);
  });
  it("suspender usuário invalida o acesso", async () => {
    const u = await makeUser("morador", c.condo.id, c.apt.id);
    await db.execute(sql`update users set status = 'suspended' where id = ${u.id}`);
    const { loadAccess } = await import("@/server/access");
    expect(await loadAccess(db, u.id)).toBeNull();
  });
});
