import { count, eq } from "drizzle-orm";
import Link from "next/link";
import { createRoleAction, deleteRoleAction } from "@/actions/admin";
import { Panel } from "@/components/admin";
import { ActionForm, Field, Submit } from "@/components/form";
import { PageHead } from "@/components/ui";
import { db } from "@/db";
import { roles, userRoles } from "@/db/schema";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Perfis" };
export default async function Page() {
  const a = await requireAdmin("perfis.ver");
  const rows = await db.select({ role: roles, n: count(userRoles.id) }).from(roles).leftJoin(userRoles, eq(userRoles.roleId, roles.id)).groupBy(roles.id).orderBy(roles.isSystem, roles.name);
  return (
    <><PageHead title="Perfis">Cada perfil reúne permissões por recurso e ação.</PageHead>
      {a.superadmin && <Panel title="Criar perfil"><ActionForm action={createRoleAction} reset><Field label="Nome" name="name" required /><Field label="Descrição" name="description" /><Submit>Criar perfil</Submit></ActionForm></Panel>}
      <ul className="grid gap-3">{rows.map(({ role: r, n }) => <li key={r.id} className="card flex flex-wrap items-center justify-between gap-4"><span className="max-w-prose"><span className="font-medium">{r.name}</span><br /><span className="text-muted">{r.description} {n} {n === 1 ? "atribuição" : "atribuições"}.</span></span>
        <span className="flex flex-wrap gap-2"><Link className="btn btn-quiet btn-sm" href={`/admin/permissoes?perfil=${r.id}`}>Permissões</Link>{a.superadmin && !r.isSystem && <ActionForm action={deleteRoleAction} hidden={{ id: r.id }} confirm={`Excluir o perfil ${r.name}?`} className=""><Submit className="btn btn-danger btn-sm">Excluir</Submit></ActionForm>}</span></li>)}</ul></>
  );
}
