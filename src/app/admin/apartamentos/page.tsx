import { and, asc, eq, sql } from "drizzle-orm";
import { addApartmentsAction, removeStructureAction, setSpotCountAction } from "@/actions/admin";
import { CondoTabs, Panel } from "@/components/admin";
import { ActionForm, Field, Select, Submit, TextArea } from "@/components/form";
import { Empty, PageHead } from "@/components/ui";
import { db } from "@/db";
import { apartments, blocks } from "@/db/schema";
import { can } from "@/server/access";
import { adminCondos } from "@/server/admin-queries";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Apartamentos" };
export default async function Page({ searchParams }: PageProps<"/admin/apartamentos">) {
  const a = await requireAdmin("apartamentos.ver"), q = await searchParams, condos = await adminCondos(a, "apartamentos.ver"), condo = condos.find((c) => c.id === q.c) ?? condos[0];
  if (!condo) return <><PageHead title="Apartamentos" /><Empty title="Cadastre um condomínio primeiro" /></>;
  const [bs, rows] = await Promise.all([db.select().from(blocks).where(eq(blocks.condominiumId, condo.id)).orderBy(blocks.name),
    db.select({ id: apartments.id, number: apartments.number, spotCount: apartments.spotCount, blockId: apartments.blockId, used: sql<boolean>`exists (select 1 from memberships m where m.apartment_id = ${apartments.id})` }).from(apartments).where(and(eq(apartments.condominiumId, condo.id))).orderBy(asc(sql`length(${apartments.number})`), apartments.number)]);
  const edit = can(a, "apartamentos.editar", condo.id);
  const plural = (n: number) => (n === 0 ? "sem vaga" : n === 1 ? "1 vaga" : `${n} vagas`);
  const block = <Select label="Bloco" name="target">{bs.map((b) => <option key={b.id} value={`${condo.id}|${b.id}`}>{b.name}</option>)}</Select>;
  const count = <Field label="Vagas de cada um" name="spotCount" type="number" inputMode="numeric" min={0} max={10} hint={`Vazio usa o padrão do condomínio: ${plural(condo.spotsPerApartment)}.`} />;
  return (
    <><PageHead title="Apartamentos">{condo.name}</PageHead><CondoTabs condos={condos} current={condo.id} path="/admin/apartamentos" />
      {edit && bs.length > 0 && <ActionForm key={condo.id} action={addApartmentsAction} reset className="card mb-6 grid gap-4">{block}<TextArea label="Números" name="numbers" placeholder="101-108, 201-208, Cobertura" hint="Separe por vírgula. Use hífen para intervalos. Repetidos são ignorados." required />{count}<Submit>Cadastrar apartamentos</Submit></ActionForm>}
      {edit && rows.length > 0 && <Panel title="Alterar quantas vagas um apartamento tem"><ActionForm key={condo.id} action={setSpotCountAction} reset>{block}<TextArea label="Apartamentos" name="numbers" placeholder="101, 103, 201-204" hint="Somente os já cadastrados são alterados." required />{count}<p className="text-sm text-muted">Se o número aumentar depois da escolha, o morador é chamado a escolher as que faltam. Se diminuir, os vínculos atuais continuam até você alterar em Vagas.</p><Submit className="btn btn-quiet">Salvar quantidade</Submit></ActionForm></Panel>}
      {!bs.length ? <Empty title="Cadastre um bloco primeiro" /> : bs.map((b) => { const list = rows.filter((r) => r.blockId === b.id); return <section key={b.id} className="mb-7"><h2>{b.name} <span className="text-muted">({list.length})</span></h2>{list.length ? <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2">{list.map((r) => <li key={r.id} className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-surface pl-3.5"><span>{r.number}{r.spotCount !== null && <span className="block text-xs text-muted">{plural(r.spotCount)}</span>}</span>{edit && !r.used && <ActionForm action={removeStructureAction} hidden={{ kind: "apartamento", id: r.id }} confirm={`Excluir o apartamento ${r.number}?`} className="" quiet><Submit className="grid size-11 place-items-center text-muted hover:text-busy" aria-label={`Excluir apartamento ${r.number}`}>×</Submit></ActionForm>}</li>)}</ul> : <p className="mt-1 text-muted">Nenhum apartamento.</p>}</section>; })}</>
  );
}
