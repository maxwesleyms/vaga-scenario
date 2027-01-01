import { and, eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { access, db, guest, hours, makeCondo, makeUser, outbox, resetDb, roleId } from "./helpers";
import { apartments, auditLogs, condominiums, memberships, reservations, spots, userRoles, users } from "@/db/schema";
import { can, scope } from "@/server/access";
import * as admin from "@/server/admin";
import { adminBrand, findLogo, readLogo, residentBrand } from "@/server/condo-logo";
import { releaseToken } from "@/server/crypto";
import { createRelease } from "@/server/releases";
import { reserve } from "@/server/reservations";

type C = Awaited<ReturnType<typeof makeCondo>>;
let a: C, b: C, root: C["owner"];
const FORBIDDEN = /permissão/;
beforeAll(async () => { await resetDb(); a = await makeCondo("Alfa"); b = await makeCondo("Beta"); root = await access((await makeUser("superadmin")).id); });
const spotInput = (c: C, over = {}) => ({ id: null, condominiumId: c.condo.id, blockId: c.block.id, identifier: `X-${Math.random()}`.slice(0, 12), location: "", size: null, kind: "resident" as const, active: true, responsibleUserId: null, notes: "", floor: 0, apartment: "", ...over });

describe("isolamento entre condomínios", () => {
  it("o filtro de escopo só devolve registros do próprio condomínio", async () => {
    const rows = await db.select().from(spots).where(scope(a.manager, "vagas.ver", spots.condominiumId));
    expect(new Set(rows.map((r) => r.condominiumId))).toEqual(new Set([a.condo.id]));
    expect(await db.select().from(spots).where(scope(a.owner, "vagas.ver", spots.condominiumId))).toHaveLength(0);
    expect((await db.select().from(spots).where(scope(root, "vagas.ver", spots.condominiumId))).length).toBeGreaterThan(1);
  });
  it("administrador não altera estrutura, vagas, regras ou moradores de outro condomínio", async () => {
    const m = (await db.select().from(memberships).where(eq(memberships.condominiumId, b.condo.id)))[0]!;
    await expect(admin.saveBlock(db, a.manager, { id: null, condominiumId: b.condo.id, name: "Z" })).rejects.toThrow(FORBIDDEN);
    await expect(admin.addApartments(db, a.manager, { condominiumId: b.condo.id, blockId: b.block.id, numbers: "1" })).rejects.toThrow(FORBIDDEN);
    await expect(admin.saveSpot(db, a.manager, spotInput(b))).rejects.toThrow(FORBIDDEN);
    await expect(admin.saveCondominium(db, a.manager, b.condo.id, { name: "Invadido" })).rejects.toThrow(FORBIDDEN);
    await expect(admin.decideMembership(db, a.manager, m.id, false)).rejects.toThrow(FORBIDDEN);
    await expect(admin.setUserStatus(db, a.manager, b.owner.user.id, false)).rejects.toThrow(/outro condomínio/);
    await expect(admin.removeStructure(db, a.manager, "bloco", b.block.id)).rejects.toThrow(FORBIDDEN);
  });
  it("logo do condomínio: só quem administra troca, e só imagem de verdade é aceita", async () => {
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const file = (data: Buffer | string, name = "logo.png") => new File([typeof data === "string" ? data : new Uint8Array(data)], name, { type: "image/png" });
    expect(await readLogo(null)).toBeUndefined();
    await expect(readLogo(file("<svg onload=alert(1)>"))).rejects.toMatchObject({ fields: { logo: expect.stringMatching(/PNG, JPG ou WebP/) } });
    await expect(readLogo(file(Buffer.concat([png, Buffer.alloc(300 * 1024)])))).rejects.toMatchObject({ fields: { logo: expect.stringMatching(/300 KB/) } });
    const logo = (await readLogo(file(png, "foto.html")))!;
    expect(logo.mime).toBe("image/png");
    await expect(admin.saveCondominium(db, a.manager, b.condo.id, { name: "Beta" }, logo)).rejects.toThrow(FORBIDDEN);
    await expect(admin.saveCondominium(db, a.owner, a.condo.id, { name: "Alfa" }, logo)).rejects.toThrow(FORBIDDEN);
    const version = async () => (await db.select({ v: condominiums.logoVersion }).from(condominiums).where(eq(condominiums.id, a.condo.id)))[0]!.v;
    await admin.saveCondominium(db, a.manager, a.condo.id, { name: "Alfa" }, logo);
    const v = (await version())!;
    expect((await findLogo(db, a.condo.id, v))!.data.equals(png)).toBe(true);
    expect(await findLogo(db, b.condo.id, v)).toBeNull();
    expect([await adminBrand(a.manager), await residentBrand(a.owner)]).toEqual(Array(2).fill({ name: "Alfa", src: `/logo/${a.condo.id}/${v}` }));
    expect([await adminBrand(b.manager), await residentBrand(b.owner), await adminBrand(root)]).toEqual([null, null, null]);
    await admin.saveCondominium(db, a.manager, a.condo.id, { name: "Alfa" });
    expect(await version()).toBe(v);
    await admin.saveCondominium(db, a.manager, a.condo.id, { name: "Alfa" }, null);
    expect([await version(), await findLogo(db, a.condo.id, v)]).toEqual([null, null]);
    const c = await admin.saveCondominium(db, root, null, { name: "Gama" }, logo);
    expect(await findLogo(db, c.id, v)).not.toBeNull();
  });
  it("identificadores cruzados são recusados pelo próprio banco", async () => {
    await expect(admin.saveSpot(db, a.manager, spotInput(a, { blockId: b.block.id }))).rejects.toThrow();
    await expect(admin.saveSpot(db, a.manager, spotInput(a, { responsibleUserId: b.owner.user.id }))).rejects.toThrow(/morador autorizado/);
    await expect(db.insert(apartments).values({ condominiumId: a.condo.id, blockId: b.block.id, number: "9" })).rejects.toThrow();
  });
  it("contato de visitante: só dono e administração do condomínio, com registro em auditoria", async () => {
    const r = await createRelease(db, a.owner, { spotId: a.spot.id, start: hours(1), end: hours(2), visibility: "link", notes: "" });
    const x = await reserve(db, guest(releaseToken(r.id, 1)));
    for (const who of [b.manager, a.neighbor]) await expect(admin.revealContact(db, who, x.id)).rejects.toThrow(FORBIDDEN);
    expect(await admin.revealContact(db, a.manager, x.id)).toContain("+5515999990000");
    expect(await db.$count(auditLogs, and(eq(auditLogs.action, "consultar_contato"), eq(auditLogs.resourceId, x.id)))).toBe(1);
  });
});

describe("papéis e escalada de privilégios", () => {
  it("morador não executa ações administrativas", async () => {
    await expect(admin.saveSpot(db, a.owner, spotInput(a))).rejects.toThrow(FORBIDDEN);
    await expect(admin.setRolePermissions(db, a.owner, await roleId("morador"), ["auditoria.ver"])).rejects.toThrow(FORBIDDEN);
  });
  it("administrador local não cria administradores nem superadministradores", async () => {
    const base = { email: "x@exemplo.com", name: "X Y", apartmentId: null };
    await expect(admin.inviteUser(db, a.manager, { ...base, roleId: await roleId("admin_condominio"), condominiumId: a.condo.id })).rejects.toThrow(FORBIDDEN);
    await expect(admin.inviteUser(db, a.manager, { ...base, roleId: await roleId("superadmin"), condominiumId: null })).rejects.toThrow(FORBIDDEN);
    await expect(admin.grantRole(db, a.manager, { userId: a.owner.user.id, roleId: await roleId("superadmin"), condominiumId: a.condo.id })).rejects.toThrow(/global/);
    await expect(admin.setRolePermissions(db, a.manager, await roleId("morador"), [])).rejects.toThrow(FORBIDDEN);
    await admin.inviteUser(db, a.manager, { ...base, roleId: await roleId("morador"), condominiumId: a.condo.id, apartmentId: a.apt.id });
    expect(outbox.at(-1)!.to).toBe("x@exemplo.com");
  });
  it("mudança de permissão vale imediatamente; superadministrador é imutável", async () => {
    const id = await roleId("morador");
    await admin.setRolePermissions(db, root, id, ["reservas.criar", "inexistente.acao"]);
    const again = await access(a.owner.user.id);
    expect(can(again, "liberacoes.criar", a.condo.id)).toBe(false);
    await admin.setRolePermissions(db, root, id, ["liberacoes.criar", "reservas.criar"]);
    await expect(admin.setRolePermissions(db, root, await roleId("superadmin"), [])).rejects.toThrow(/fixas/);
  });
  it("preserva ao menos um superadministrador", async () => {
    const [ur] = await db.select().from(userRoles).where(eq(userRoles.userId, root.user.id));
    await expect(admin.revokeRole(db, root, ur!.id)).rejects.toThrow(/ao menos um/);
    await expect(admin.anonymizeUser(db, root.user.id)).rejects.toThrow(/ao menos um/);
  });
  it("auditoria não pode ser alterada nem apagada", async () => {
    await expect(db.execute(sql`update audit_logs set action = 'x'`)).rejects.toThrow();
    await expect(db.execute(sql`delete from audit_logs`)).rejects.toThrow();
  });
});

describe("gestão e LGPD", () => {
  it("importa as 104 vagas das duas folhas sem duplicar", async () => {
    // G-025 já existe neste condomínio, sem posição: ganha a posição e mantém o responsável.
    expect(await admin.importPlan(db, b.manager, b.condo.id)).toBe(104);
    const [old] = await db.select().from(spots).where(eq(spots.id, b.spot.id));
    expect(old).toMatchObject({ responsibleUserId: b.owner.user.id, floor: 0 });
    expect(old!.plan).not.toBeNull();
    expect(await admin.importPlan(db, b.manager, b.condo.id)).toBe(0);
  });
  it("vincula vaga após pedido do morador", async () => {
    const { spotClaims } = await import("@/db/schema");
    const [s] = await db.select().from(spots).where(and(eq(spots.condominiumId, b.condo.id), eq(spots.identifier, "G-030")));
    const [cl] = await db.insert(spotClaims).values({ condominiumId: b.condo.id, spotId: s!.id, userId: b.neighbor.user.id }).returning();
    await expect(admin.decideClaim(db, a.manager, cl!.id, true)).rejects.toThrow(FORBIDDEN);
    await admin.decideClaim(db, b.manager, cl!.id, true);
    expect(await db.$count(spots, eq(spots.responsibleUserId, b.neighbor.user.id))).toBe(1);
  });
  it("cadastra intervalos de apartamentos", () => {
    expect(admin.parseApartments("101-103, 201\nCobertura")).toEqual(["101", "102", "103", "201", "Cobertura"]);
    expect(() => admin.parseApartments("9-1")).toThrow();
  });
  it("exporta e depois anonimiza os dados do titular", async () => {
    const r = await createRelease(db, b.neighbor, { spotId: (await db.select().from(spots).where(eq(spots.responsibleUserId, b.neighbor.user.id)))[0]!.id, start: hours(1), end: hours(2), visibility: "link", notes: "" });
    const x = await reserve(db, guest(releaseToken(r.id, 1)));
    const data = await admin.exportUserData(db, b.neighbor.user.id);
    expect(data.titular!.email).toBe(b.neighbor.user.email);
    expect(JSON.stringify(data)).not.toContain("argon2");
    await admin.anonymizeUser(db, b.neighbor.user.id);
    const [u] = await db.select().from(users).where(eq(users.id, b.neighbor.user.id));
    expect([u!.name, u!.status]).toEqual(["Conta removida", "anonymized"]);
    expect((await db.select().from(reservations).where(eq(reservations.id, x.id)))[0]!.status).toBe("cancelled");
  });
});
