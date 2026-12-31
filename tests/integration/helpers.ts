import path from "node:path";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { vi } from "vitest";
import { db, getDb } from "@/db";
import { apartments, blocks, condominiums, memberships, roles, spots, userRoles, users } from "@/db/schema";
import { loadAccess } from "@/server/access";
import type { Mail } from "@/server/email";
import { ensureSystemRoles } from "@/server/roles";

export { db };
export const outbox: Mail[] = [];
vi.mock("@/server/email", async (original) => ({ ...(await original<object>()), sendMail: async (m: Mail) => void outbox.push(m) }));

export async function resetDb() {
  if (!process.env.DATABASE_URL!.includes("test")) throw new Error("Recusado: o banco de teste precisa conter 'test' no nome");
  await db.execute(sql`drop schema if exists public cascade`);
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await db.execute(sql`create schema public`);
  await migrate(getDb(), { migrationsFolder: path.join(process.cwd(), "drizzle") });
  await ensureSystemRoles(db);
  outbox.length = 0;
}

let n = 0;
export async function makeUser(role?: string, condominiumId: string | null = null, apartmentId?: string) {
  n++;
  const [u] = await db.insert(users).values({ name: `Pessoa ${n}`, email: `p${n}@exemplo.com`, passwordHash: "x", emailNotifications: false }).returning();
  if (role) {
    const all = await db.select().from(roles);
    await db.insert(userRoles).values({ userId: u!.id, roleId: all.find((r) => r.key === role)!.id, condominiumId });
  }
  if (apartmentId) await db.insert(memberships).values({ userId: u!.id, condominiumId: condominiumId!, apartmentId, status: "active" });
  return u!;
}
export const access = async (id: string) => (await loadAccess(db, id))!;
export const roleId = async (key: string) => (await db.select().from(roles)).find((r) => r.key === key)!.id;

export async function makeCondo(name: string, over: Partial<typeof condominiums.$inferInsert> = {}) {
  const [condo] = await db.insert(condominiums).values({ name, slug: name.toLowerCase(), rulesText: "Respeite a sinalização.", ...over }).returning();
  const [block] = await db.insert(blocks).values({ condominiumId: condo!.id, name: "Torre A" }).returning();
  const [apt] = await db.insert(apartments).values({ condominiumId: condo!.id, blockId: block!.id, number: "101" }).returning();
  const owner = await makeUser("morador", condo!.id, apt!.id);
  const neighbor = await makeUser("morador", condo!.id, apt!.id);
  const manager = await makeUser("admin_condominio", condo!.id);
  const [spot] = await db.insert(spots).values({ condominiumId: condo!.id, identifier: "G-025", responsibleUserId: owner.id }).returning();
  return { condo: condo!, block: block!, apt: apt!, spot: spot!, owner: await access(owner.id), neighbor: await access(neighbor.id), manager: await access(manager.id) };
}
export const hours = (h: number) => new Date(Math.ceil(Date.now() / 60_000) * 60_000 + h * 3_600_000);
export const guest = (token: string, over = {}) => ({
  via: { token }, name: "Visita Teste", contact: "+5515999990000", contactKind: "phone" as const, emailOptIn: false, rulesVersion: 1, ...over,
});
/** Desloca liberação e reserva para o passado, simulando a passagem do tempo. */
export const shift = async (releaseId: string, h: number) => {
  await db.execute(sql`update releases set starts_at = starts_at - make_interval(hours => ${h}), ends_at = ends_at - make_interval(hours => ${h}) where id = ${releaseId}`);
  await db.execute(sql`update reservations set starts_at = starts_at - make_interval(hours => ${h}), ends_at = ends_at - make_interval(hours => ${h}) where release_id = ${releaseId}`);
};
