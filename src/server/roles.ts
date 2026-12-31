import type { Conn } from "@/db";
import { rolePermissions, roles } from "@/db/schema";
import { SYSTEM_ROLES } from "@/lib/permissions";

/** Cria papéis de sistema ausentes; não sobrescreve permissões já ajustadas no painel. */
export async function ensureSystemRoles(db: Conn) {
  for (const r of SYSTEM_ROLES) {
    const [created] = await db.insert(roles)
      .values({ key: r.key, name: r.name, description: r.description, isSystem: true })
      .onConflictDoNothing().returning();
    if (created && r.permissions.length)
      await db.insert(rolePermissions).values(r.permissions.map((permission) => ({ roleId: created.id, permission })));
  }
}
