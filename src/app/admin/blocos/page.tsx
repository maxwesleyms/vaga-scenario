import { and, count, eq } from "drizzle-orm";
import { removeStructureAction, saveBlockAction } from "@/actions/admin";
import { CondoTabs } from "@/components/admin";
import { ActionForm, Field, Submit } from "@/components/form";
import { Empty, PageHead } from "@/components/ui";
import { db } from "@/db";
import { apartments, blocks } from "@/db/schema";
import { can, scope } from "@/server/access";
import { adminCondos } from "@/server/admin-queries";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Blocos" };
export default async function Page({ searchParams }: PageProps<"/admin/blocos">) {
  const a = await requireAdmin("blocos.ver"), q = await searchParams, condos = await adminCondos(a, "blocos.ver"), condo = condos.find((c) => c.id === q.c) ?? condos[0];
  if (!condo) return <><PageHead title="Blocos" /><Empty title="Cadastre um condomínio primeiro" /></>;
  const rows = await db.select({ id: blocks.id, name: blocks.name, n: count(apartments.id) }).from(blocks).leftJoin(apartments, eq(apartments.blockId, blocks.id)).where(and(eq(blocks.condominiumId, condo.id), scope(a, "blocos.ver", blocks.condominiumId))).groupBy(blocks.id).orderBy(blocks.name);
  const edit = can(a, "blocos.editar", condo.id);
  return (
    <><PageHead title="Blocos">{condo.name}</PageHead><CondoTabs condos={condos} current={condo.id} path="/admin/blocos" />
      {edit && <ActionForm key={condo.id} action={saveBlockAction} reset hidden={{ condominiumId: condo.id, id: "" }} className="card mb-6 flex flex-wrap items-end gap-3"><Field label="Novo bloco ou torre" name="name" required /><Submit>Cadastrar bloco</Submit></ActionForm>}
      {rows.length ? <ul className="grid gap-3">{rows.map((b) => <li key={b.id} className="card flex flex-wrap items-end justify-between gap-3">{edit ? <><ActionForm action={saveBlockAction} hidden={{ condominiumId: condo.id, id: b.id }} className="flex flex-wrap items-end gap-3"><Field label={`Nome (${b.n} apartamentos)`} name="name" defaultValue={b.name} /><Submit className="btn btn-quiet">Salvar</Submit></ActionForm>{b.n === 0 && <ActionForm action={removeStructureAction} hidden={{ kind: "bloco", id: b.id }} confirm={`Excluir ${b.name}?`} className=""><Submit className="btn btn-danger">Excluir</Submit></ActionForm>}</> : <span>{b.name}, {b.n} apartamentos</span>}</li>)}</ul> : <Empty title="Nenhum bloco cadastrado">Moradores só conseguem se cadastrar quando houver bloco e apartamento.</Empty>}</>
  );
}
