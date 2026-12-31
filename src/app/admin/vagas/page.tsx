import { asc, eq } from "drizzle-orm";
import { decideClaimAction, saveSpotAction } from "@/actions/admin";
import { CondoTabs, Panel } from "@/components/admin";
import { ActionForm, Check, Field, Select, Submit, TextArea } from "@/components/form";
import { GarageMap } from "@/components/garage-map";
import { Empty, PageHead, StatusBadge } from "@/components/ui";
import { db } from "@/db";
import { blocks, spots, users } from "@/db/schema";
import { can } from "@/server/access";
import { adminCondos, pendingClaims } from "@/server/admin-queries";
import { garageMap, residentsOf } from "@/server/queries";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Vagas" };
const KIND = { resident: "Morador", visitor: "Visitante", accessible: "PCD" };
export default async function Page({ searchParams }: PageProps<"/admin/vagas">) {
  const a = await requireAdmin("vagas.ver"), q = await searchParams, condos = await adminCondos(a, "vagas.ver"), condo = condos.find((c) => c.id === q.c) ?? condos[0];
  if (!condo) return <><PageHead title="Vagas" /><Empty title="Cadastre um condomínio primeiro" /></>;
  const [map, rows, bs, people, claims] = await Promise.all([garageMap(condo.id), db.select({ s: spots, who: users.name }).from(spots).leftJoin(users, eq(users.id, spots.responsibleUserId)).where(eq(spots.condominiumId, condo.id)).orderBy(asc(spots.identifier)),
    db.select().from(blocks).where(eq(blocks.condominiumId, condo.id)).orderBy(blocks.name), residentsOf(condo.id), pendingClaims(a)]);
  const status = new Map(map.map((m) => [m.id, m.status])), edit = can(a, "vagas.editar", condo.id);
  const form = (s?: (typeof rows)[number]["s"]) => <ActionForm action={saveSpotAction} reset={!s} hidden={{ id: s?.id, condominiumId: condo.id }} className="grid gap-4 sm:grid-cols-2">
    <Field label="Identificador" name="identifier" defaultValue={s?.identifier} placeholder="G-025" required /><Field label="Localização" name="location" defaultValue={s?.location} />
    <Select label="Bloco" name="blockId" defaultValue={s?.blockId ?? ""}><option value="">Nenhum</option>{bs.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
    <Select label="Responsável" name="responsibleUserId" defaultValue={s?.responsibleUserId ?? ""}><option value="">Nenhum</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
    <Select label="Tipo" name="kind" defaultValue={s?.kind ?? "resident"}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
    <Select label="Tamanho" name="size" defaultValue={s?.size ?? ""}><option value="">Não informado</option><option>P</option><option>M</option><option>G</option></Select>
    <div className="sm:col-span-2"><TextArea label="Observações" name="notes" defaultValue={s?.notes} maxLength={500} /></div><Check name="active" label="Vaga ativa" defaultChecked={s?.active ?? true} /><Submit className={s ? "btn btn-quiet" : "btn btn-primary"}>{s ? "Salvar" : "Cadastrar vaga"}</Submit></ActionForm>;
  return (
    <><PageHead title="Vagas">{condo.name}</PageHead><CondoTabs condos={condos} current={condo.id} path="/admin/vagas" />
      {claims.length > 0 && <section className="card mb-6"><h2>Pedidos de vínculo</h2><ul className="mt-2 divide-y divide-line">{claims.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span>{c.user} pediu a vaga {c.spot}<br /><span className="text-sm text-muted">{c.condo}{c.currentId && ". Já tem responsável, que será substituído."}</span></span><span className="flex gap-2">{(["approve", "reject"] as const).map((d) => <ActionForm key={d} action={decideClaimAction} hidden={{ id: c.id, decision: d }} className=""><Submit className={`btn btn-sm ${d === "approve" ? "btn-primary" : "btn-danger"}`}>{d === "approve" ? "Aprovar" : "Recusar"}</Submit></ActionForm>)}</span></li>)}</ul></section>}
      {map.length > 0 && <div className="card mb-6"><GarageMap key={condo.id} spots={map} /></div>}
      {edit && <Panel title="Cadastrar vaga" open={!rows.length}>{form()}</Panel>}
      {rows.length ? <ul className="grid gap-2">{rows.map(({ s, who }) => <li key={s.id}><details className="rounded-xl border border-line bg-surface px-4"><summary className="flex min-h-13 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2"><span><span className="font-display text-lg">{s.identifier}</span> <span className="text-sm text-muted">{KIND[s.kind]}{s.size && `, ${s.size}`}. {who ?? "Sem responsável"}</span></span><StatusBadge status={status.get(s.id) ?? "busy"} /></summary><div className="border-t border-line py-4">{edit ? form(s) : <p className="text-muted">{s.location || "Sem localização"}</p>}</div></details></li>)}</ul> : <Empty title="Nenhuma vaga cadastrada">No Scenario Campolim, use a importação da planta em Condomínios.</Empty>}</>
  );
}
