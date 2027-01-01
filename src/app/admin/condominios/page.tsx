import Link from "next/link";
import { importPlanAction, saveCondominiumAction } from "@/actions/admin";
import { Panel } from "@/components/admin";
import { ActionForm, Check, Field, Submit } from "@/components/form";
import { Badge, Empty, PageHead } from "@/components/ui";
import { can } from "@/server/access";
import { adminCondos } from "@/server/admin-queries";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Condomínios" };
export default async function Page() {
  const a = await requireAdmin("condominios.ver"), condos = await adminCondos(a, "condominios.ver");
  const fields = (c?: (typeof condos)[number]) => <><Field label="Nome" name="name" defaultValue={c?.name} required /><Field label="Endereço" name="address" defaultValue={c?.address} /><Field label="Cidade e estado" name="city" defaultValue={c?.city} /></>;
  return (
    <><PageHead title="Condomínios" />
      {can(a, "condominios.criar") && <Panel title="Cadastrar condomínio" open={!condos.length}><ActionForm action={saveCondominiumAction} reset>{fields()}<Submit>Cadastrar</Submit></ActionForm></Panel>}
      {condos.length ? <ul className="grid gap-3">{condos.map((c) => <li key={c.id}><details className="card py-0"><summary className="flex min-h-16 flex-wrap items-center justify-between gap-3 py-3"><span><span className="font-medium">{c.name}</span><br /><span className="text-sm text-muted">{[c.address, c.city].filter(Boolean).join(", ") || "Sem endereço"}</span></span><Badge tone={c.active ? "text-available" : "text-inactive"}>{c.active ? "Ativo" : "Inativo"}</Badge></summary>
        <div className="grid gap-6 border-t border-line py-4">
          <p className="flex flex-wrap gap-x-5">{[["blocos", "Blocos"], ["apartamentos", "Apartamentos"], ["vagas", "Vagas"], ["configuracoes", "Regras"]].map(([h, l]) => <Link key={h} className="link inline-flex min-h-11 items-center" href={`/admin/${h}?c=${c.id}`}>{l}</Link>)}</p>
          {can(a, "condominios.editar", c.id) && <ActionForm action={saveCondominiumAction} hidden={{ id: c.id }}>{fields(c)}<Check name="active" label="Condomínio ativo" defaultChecked={c.active} /><Submit className="btn btn-quiet">Salvar</Submit></ActionForm>}
          {can(a, "vagas.editar", c.id) && <div><h3>Planta do Scenario Campolim</h3><p className="mt-1 mb-3 text-muted">Cria as 68 vagas do térreo conforme a folha 102 (R03), com posição na garagem 3D. As vagas dos outros andares são cadastradas em Vagas. Não altera vagas já cadastradas. Use somente neste empreendimento.</p><ActionForm action={importPlanAction} hidden={{ id: c.id }} confirm={`Importar as vagas da planta para ${c.name}?`}><Submit className="btn btn-quiet">Importar vagas da planta</Submit></ActionForm></div>}
        </div></details></li>)}</ul> : <Empty title="Nenhum condomínio cadastrado" />}</>
  );
}
