import { eq, inArray } from "drizzle-orm";
import { decideMembershipAction, grantRoleAction, inviteAction, inviteUserAction, renameUserAction, revokeRoleAction, userStatusAction } from "@/actions/admin";
import { Pager, pageOf, Panel } from "@/components/admin";
import { ActionForm, Field, Select, Submit } from "@/components/form";
import { Badge, Empty, PageHead } from "@/components/ui";
import { db } from "@/db";
import { apartments, blocks, roles } from "@/db/schema";
import { formatDateTime } from "@/lib/time";
import { canAnywhere } from "@/server/access";
import { adminCondos, listUsers, openInvites, pendingMembers } from "@/server/admin-queries";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Usuários" };
export default async function Page({ searchParams }: PageProps<"/admin/usuarios">) {
  const a = await requireAdmin("usuarios.ver"), sp = await searchParams, q = String(sp.q ?? "").slice(0, 80), page = pageOf(sp.p);
  const mayInvite = canAnywhere(a, "usuarios.convidar"), mayEdit = canAnywhere(a, "usuarios.editar"), maySuspend = canAnywhere(a, "usuarios.suspender"), mayAuth = canAnywhere(a, "usuarios.autorizar");
  const [list, waiting, invited, condos, allRoles] = await Promise.all([listUsers(a, q, page), pendingMembers(a), openInvites(a), adminCondos(a, "usuarios.convidar"), db.select().from(roles).orderBy(roles.name)]);
  const units = condos.length ? await db.select({ id: apartments.id, number: apartments.number, block: blocks.name, condo: apartments.condominiumId }).from(apartments).innerJoin(blocks, eq(blocks.id, apartments.blockId)).where(inArray(apartments.condominiumId, condos.map((c) => c.id))).orderBy(blocks.name, apartments.number) : [];
  // Lista apenas o que o servidor aceitaria; a regra de verdade está em assertGrantable.
  const grantable = allRoles.filter((r) => r.key !== "visitante" && (a.superadmin || r.key === "morador"));
  const condoSelect = <Select label="Condomínio" name="condominiumId" defaultValue={condos.length === 1 && !a.superadmin ? condos[0]!.id : ""}><option value="">{a.superadmin ? "Nenhum (perfil global)" : "Selecione"}</option>{condos.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>;
  return (
    <><PageHead title="Usuários" />
      {waiting.length > 0 && <section className="card mb-6"><h2>Aguardando autorização</h2><ul className="mt-2 divide-y divide-line">{waiting.map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span>{m.name}<br /><span className="text-sm text-muted">{m.email}. {m.condo}, {m.block}, apto {m.number}</span></span>{mayAuth && <span className="flex gap-2">{(["approve", "reject"] as const).map((d) => <ActionForm key={d} action={decideMembershipAction} hidden={{ id: m.id, decision: d }} className=""><Submit className={`btn btn-sm ${d === "approve" ? "btn-primary" : "btn-danger"}`}>{d === "approve" ? "Autorizar" : "Recusar"}</Submit></ActionForm>)}</span>}</li>)}</ul></section>}
      {mayInvite && <Panel title="Convidar usuário"><ActionForm action={inviteUserAction} reset className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome completo" name="name" required /><Field label="E-mail" name="email" type="email" required />
        <Select label="Perfil" name="roleId" defaultValue={grantable.find((r) => r.key === "morador")?.id}>{grantable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>{condoSelect}
        <Select label="Apartamento" name="apartmentId" hint="Obrigatório para moradores."><option value="">Nenhum</option>{condos.map((c) => <optgroup key={c.id} label={c.name}>{units.filter((u) => u.condo === c.id).map((u) => <option key={u.id} value={u.id}>{u.block}, {u.number}</option>)}</optgroup>)}</Select>
        <span className="sm:col-span-2"><Submit>Enviar convite</Submit></span></ActionForm></Panel>}
      {invited.length > 0 && <Panel title={`Convites abertos (${invited.length})`}><ul className="divide-y divide-line">{invited.map((i) => <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span>{i.name}<br /><span className="text-sm text-muted">{i.email}. {i.role}{i.condo && `, ${i.condo}`}. {i.expired ? "Expirado" : `Vale até ${formatDateTime(i.expiresAt)}`}</span></span><span className="flex gap-2">{([["resend", "Reenviar"], ["revoke", "Revogar"]] as const).map(([op, l]) => <ActionForm key={op} action={inviteAction} hidden={{ id: i.id, op }} className=""><Submit className="btn btn-quiet btn-sm">{l}</Submit></ActionForm>)}</span></li>)}</ul></Panel>}
      <form className="mb-4 flex gap-2" role="search"><label className="flex-1"><span className="sr-only">Buscar por nome ou e-mail</span><input name="q" defaultValue={q} className="input" placeholder="Buscar por nome ou e-mail" /></label><button className="btn btn-quiet">Buscar</button></form>
      {list.rows.length ? <ul className="grid gap-3">{list.rows.map((u) => <li key={u.id}><details className="card py-0"><summary className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 py-3"><span className="min-w-0"><span className="font-medium">{u.name}</span><br /><span className="text-sm break-all text-muted">{u.email}</span></span><Badge tone={u.status === "active" ? "text-available" : "text-busy"}>{u.status === "active" ? "Ativo" : "Desativado"}</Badge></summary>
        <div className="grid gap-5 border-t border-line py-4">
          <p className="text-sm text-muted">Último acesso: {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "nunca"}</p>
          <div><h3>Perfis</h3><ul>{u.roles.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5"><span>{r.role}{r.condo ? `, ${r.condo}` : " (global)"}</span>{a.superadmin && r.key !== "morador" && <ActionForm action={revokeRoleAction} hidden={{ id: r.id }} confirm={`Remover o perfil ${r.role}?`} className=""><Submit className="btn btn-quiet btn-sm">Remover</Submit></ActionForm>}</li>)}</ul>{!u.roles.length && <p className="text-muted">Nenhum</p>}</div>
          {u.units.length > 0 && <div><h3>Unidades</h3><ul>{u.units.map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5"><span>{m.condo}, {m.block}, apto {m.number} <span className="text-muted">({{ active: "autorizada", pending: "aguardando", rejected: "não autorizada" }[m.status]})</span></span>{mayAuth && <ActionForm action={decideMembershipAction} hidden={{ id: m.id, decision: m.status === "active" ? "reject" : "approve" }} confirm={m.status === "active" ? "Revogar o vínculo? As liberações abertas deste morador no condomínio serão canceladas." : undefined} className=""><Submit className="btn btn-quiet btn-sm">{m.status === "active" ? "Revogar vínculo" : "Autorizar"}</Submit></ActionForm>}</li>)}</ul></div>}
          {mayEdit && <ActionForm action={renameUserAction} hidden={{ id: u.id }} className="flex flex-wrap items-end gap-3"><Field label="Nome" name="name" defaultValue={u.name} /><Submit className="btn btn-quiet">Salvar nome</Submit></ActionForm>}
          {a.superadmin && <ActionForm action={grantRoleAction} hidden={{ userId: u.id }} className="grid items-end gap-3 sm:grid-cols-3"><Select label="Atribuir perfil" name="roleId">{grantable.filter((r) => r.key !== "morador").map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>{condoSelect}<Submit className="btn btn-quiet">Atribuir</Submit></ActionForm>}
          {maySuspend && u.id !== a.user.id && <ActionForm action={userStatusAction} hidden={{ id: u.id, active: u.status === "active" ? "0" : "1" }} confirm={u.status === "active" ? `Desativar ${u.name}? As sessões abertas serão encerradas.` : undefined} className=""><Submit className={`btn btn-sm ${u.status === "active" ? "btn-danger" : "btn-quiet"}`}>{u.status === "active" ? "Desativar usuário" : "Ativar usuário"}</Submit></ActionForm>}
        </div></details></li>)}</ul> : <Empty title="Nenhum usuário encontrado" />}
      <Pager page={page} more={list.more} path="/admin/usuarios" query={{ q }} /></>
  );
}
