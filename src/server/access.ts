import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { Conn } from "@/db";
import { rolePermissions, roles, userRoles, users } from "@/db/schema";
import { ALL_PERMISSIONS, GLOBAL_ONLY, type Permission, isPermission } from "@/lib/permissions";
import { ForbiddenError } from "./errors";

export type Access = {
  user: { id: string; name: string; email: string; emailNotifications: boolean };
  superadmin: boolean;
  /** Permissões globais (papel sem condomínio). */
  global: Set<Permission>;
  /** Permissões por condomínio. */
  byCondo: Map<string, Set<Permission>>;
  roleNames: string[];
};

export async function loadAccess(db: Conn, userId: string): Promise<Access | null> {
  const [user] = await db.select().from(users).where(and(eq(users.id, userId), eq(users.status, "active")));
  if (!user) return null;
  const rows = await db
    .select({ key: roles.key, name: roles.name, condo: userRoles.condominiumId, permission: rolePermissions.permission })
    .from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId))
    .leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .where(eq(userRoles.userId, userId));
  const superadmin = rows.some((r) => r.key === "superadmin" && r.condo === null);
  const global = new Set<Permission>(superadmin ? ALL_PERMISSIONS : []);
  const byCondo = new Map<string, Set<Permission>>();
  for (const r of rows) {
    if (!r.condo) {
      if (r.permission && isPermission(r.permission)) global.add(r.permission);
      continue;
    }
    if (!byCondo.has(r.condo)) byCondo.set(r.condo, new Set());
    if (r.permission && isPermission(r.permission) && !GLOBAL_ONLY.includes(r.permission)) byCondo.get(r.condo)!.add(r.permission);
  }
  return {
    user: { id: user.id, name: user.name, email: user.email, emailNotifications: user.emailNotifications },
    superadmin, global, byCondo, roleNames: [...new Set(rows.map((r) => r.name))],
  };
}

export const can = (a: Access, p: Permission, condoId?: string | null) =>
  a.global.has(p) || Boolean(condoId && a.byCondo.get(condoId)?.has(p));
export const canAnywhere = (a: Access, p: Permission) => a.global.has(p) || [...a.byCondo.values()].some((s) => s.has(p));

export function requireCan(a: Access, p: Permission, condoId?: string | null) {
  if (!can(a, p, condoId)) throw new ForbiddenError();
}

/** Filtro obrigatório de isolamento: restringe a consulta aos condomínios em que há a permissão. */
export function scope(a: Access, p: Permission, column: PgColumn): SQL {
  if (a.global.has(p)) return sql`true`;
  const ids = [...a.byCondo].filter(([, s]) => s.has(p)).map(([id]) => id);
  return ids.length ? inArray(column, ids) : sql`false`;
}
