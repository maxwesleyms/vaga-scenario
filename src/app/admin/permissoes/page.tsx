import { eq } from "drizzle-orm";
import Link from "next/link";
import { rolePermissionsAction } from "@/actions/admin";
import { ActionForm, Submit } from "@/components/form";
import { Notice, PageHead } from "@/components/ui";
import { db } from "@/db";
import { rolePermissions, roles } from "@/db/schema";
import { GLOBAL_ONLY, type Permission, RESOURCES } from "@/lib/permissions";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Permissões" };
export default async function Page({ searchParams }: PageProps<"/admin/permissoes">) {
  const a = await requireAdmin("perfis.ver"), q = await searchParams;
  const all = await db.select().from(roles).orderBy(roles.name), role = all.find((r) => r.id === q.perfil) ?? all.find((r) => r.key === "admin_condominio")!;
  const has = new Set((await db.select().from(rolePermissions).where(eq(rolePermissions.roleId, role.id))).map((p) => p.permission));
  const fixed = role.key === "superadmin" || role.key === "visitante" || !a.superadmin;
  return (
    <><PageHead title="Permissões">As mudanças valem na próxima ação de cada usuário.</PageHead>
      <nav aria-label="Perfis" className="mb-5 flex flex-wrap gap-x-5">{all.map((r) => <Link key={r.id} href={`/admin/permissoes?perfil=${r.id}`} aria-current={r.id === role.id ? "true" : undefined} className={`inline-flex min-h-11 items-center ${r.id === role.id ? "font-medium" : "link"}`}>{r.name}</Link>)}</nav>
      {fixed && <Notice>{a.superadmin ? "As permissões deste perfil são fixas." : "Somente o superadministrador altera permissões."}</Notice>}
      <ActionForm key={role.id} action={rolePermissionsAction} hidden={{ id: role.id }} className="card"><div className="divide-y divide-line">
        {Object.entries(RESOURCES).map(([res, def]) => <fieldset key={res} className="grid gap-x-6 py-3 sm:grid-cols-[14rem_1fr]" disabled={fixed}><legend className="contents"><span className="pt-2.5 font-medium">{def.label}</span></legend><div className="flex flex-wrap gap-x-6">
          {Object.entries(def.actions).map(([act, label]) => { const p = `${res}.${act}` as Permission, blocked = role.isSystem && GLOBAL_ONLY.includes(p) && role.key !== "superadmin"; return <label key={p} className={`flex min-h-11 items-center gap-2.5 ${blocked ? "text-muted" : ""}`}><input type="checkbox" name="permission" value={p} defaultChecked={role.key === "superadmin" || has.has(p)} disabled={blocked} className="size-5 accent-(--brand)" />{label}{blocked && " (só global)"}</label>; })}
        </div></fieldset>)}</div>{!fixed && <Submit className="btn btn-primary mt-4">Salvar permissões</Submit>}</ActionForm></>
  );
}
