import { asc, eq, sql } from "drizzle-orm";
import { addSpotsAction, decideClaimAction, reopenChoiceAction, saveSpotAction } from "@/actions/admin";
import { CondoTabs, Panel } from "@/components/admin";
import { ActionForm, Check, Field, Select, Submit, TextArea } from "@/components/form";
import { GarageMap } from "@/components/garage-map";
import { Empty, PageHead, StatusBadge } from "@/components/ui";
import { db } from "@/db";
import { floorLabel } from "@/lib/plan";
import { apartments, blocks, spots, users } from "@/db/schema";
import { can } from "@/server/access";
import { adminCondos, pendingClaims } from "@/server/admin-queries";
import { garageMap, residentsOf } from "@/server/queries";
import { housemates } from "@/server/household";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Vagas" };
const FLOORS = Array.from({ length: 13 }, (_, i) => i - 2);
const KIND = { resident: "Morador", visitor: "Visitante", accessible: "PCD" };
export default async function Page({ searchParams }: PageProps<"/admin/vagas">) {
  const a = await requireAdmin("vagas.ver"), q = await searchParams, condos = await adminCondos(a, "vagas.ver"), condo = condos.find((c) => c.id === q.c) ?? condos[0];
  if (!condo) return <><PageHead title="Vagas" /><Empty title="Cadastre um condomínio primeiro" /></>;
  const [map, rows, bs, people, claims, units] = await Promise.all([garageMap(condo.id), db.select({ s: spots, who: users.name }).from(spots).leftJoin(users, eq(users.id, spots.responsibleUserId)).where(eq(spots.condominiumId, condo.id)).orderBy(asc(spots.identifier)),
    db.select().from(blocks).where(eq(blocks.condominiumId, condo.id)).orderBy(blocks.name), residentsOf(condo.id), pendingClaims(a),
    db.select({ id: apartments.id, chosen: apartments.spotChosenAt, label: sql<string>`${blocks.name} || ', ' || ${apartments.number}` }).from(apartments).innerJoin(blocks, eq(blocks.id, apartments.blockId)).where(eq(apartments.condominiumId, condo.id)).orderBy(blocks.name, sql`length(${apartments.number})`, apartments.number)]);
  const mates = await housemates(db, [...new Set(rows.flatMap((r) => r.s.apartmentId ?? []))]);
  const peopleOf = (s: (typeof rows)[number]["s"], who: string | null) => [...new Set([...(who ? [who] : []), ...mates.filter((m) => m.apartmentId === s.apartmentId).map((m) => m.name)])].join(", ") || "Sem responsável";
  const status = new Map(map.map((m) => [m.id, m.status])), edit = can(a, "vagas.editar", condo.id), unit = new Map(units.map((u) => [u.id, u]));
  const withSpot = new Set(rows.map((r) => r.s.apartmentId)), noSpot = units.filter((u) => u.chosen && !withSpot.has(u.id));
  const floorSelect = (v: number) => <Select label="Andar" name="floor" defaultValue={v}>{FLOORS.map((f) => <option key={f} value={f}>{floorLabel(f)}</option>)}</Select>;
  const form = (s?: (typeof rows)[number]["s"]) => <ActionForm action={saveSpotAction} reset={!s} hidden={{ id: s?.id, condominiumId: condo.id }} className="grid gap-4 sm:grid-cols-2">
    <Field label="Identificador" name="identifier" defaultValue={s?.identifier} placeholder="G-025" required />{floorSelect(s?.floor ?? 0)}<Field label="Localização" name="location" defaultValue={s?.location} />
    <Select label="Bloco" name="blockId" defaultValue={s?.blockId ?? ""}><option value="">Nenhum</option>{bs.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
    <Field label="Apartamento" name="apartment" list="aptos" autoComplete="off" defaultValue={(s?.apartmentId && unit.get(s.apartmentId)?.label) || ""} placeholder="Bloco, número" hint="Deixe vazio para desvincular." />
    <Select label="Responsável" hint="Os demais moradores do apartamento também podem usar e liberar." name="responsibleUserId" defaultValue={s?.responsibleUserId ?? ""}><option value="">Nenhum</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
    <Select label="Tipo" name="kind" defaultValue={s?.kind ?? "resident"}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
    <Select label="Tamanho" name="size" defaultValue={s?.size ?? ""}><option value="">Não informado</option><option>P</option><option>M</option><option>G</option></Select>
    <div className="sm:col-span-2"><TextArea label="Observações" name="notes" defaultValue={s?.notes} maxLength={500} /></div><Check name="active" label="Vaga ativa" defaultChecked={s?.active ?? true} /><Submit className={s ? "btn btn-quiet" : "btn btn-primary"}>{s ? "Salvar" : "Cadastrar vaga"}</Submit></ActionForm>;
  return (
    <><PageHead title="Vagas">{condo.name}</PageHead><CondoTabs condos={condos} current={condo.id} path="/admin/vagas" />
      {claims.length > 0 && <section className="card mb-6"><h2>Pedidos de vínculo</h2><ul className="mt-2 divide-y divide-line">{claims.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span>{c.user} pediu a vaga {c.spot}<br /><span className="text-sm text-muted">{c.condo}{c.currentId && ". Já tem responsável, que será substituído."}</span></span><span className="flex gap-2">{(["approve", "reject"] as const).map((d) => <ActionForm key={d} action={decideClaimAction} hidden={{ id: c.id, decision: d }} className=""><Submit className={`btn btn-sm ${d === "approve" ? "btn-primary" : "btn-danger"}`}>{d === "approve" ? "Aprovar" : "Recusar"}</Submit></ActionForm>)}</span></li>)}</ul></section>}
      {map.length > 0 && <div className="card mb-6"><GarageMap key={condo.id} spots={map} /></div>}
      {edit && <datalist id="aptos">{units.map((u) => <option key={u.id} value={u.label} />)}</datalist>}
      {edit && <Panel title="Cadastrar várias vagas de um andar"><ActionForm key={condo.id} action={addSpotsAction} reset hidden={{ condominiumId: condo.id }} className="grid gap-4 sm:grid-cols-2">
        {floorSelect(1)}<Field label="Prefixo" name="prefix" defaultValue="G-" maxLength={8} hint="Vem antes do número, como em G-100." />
        <div className="sm:col-span-2"><TextArea label="Números das vagas" name="numbers" placeholder="100-120, 131" hint="Separe por vírgula. Use hífen para intervalos. Repetidos são ignorados." required /></div><Submit>Cadastrar vagas do andar</Submit></ActionForm></Panel>}
      {edit && <Panel title="Cadastrar vaga" open={!rows.length}>{form()}</Panel>}
      {edit && noSpot.length > 0 && <Panel title={`Apartamentos que informaram não ter vaga (${noSpot.length})`}><ul className="divide-y divide-line">{noSpot.map((u) => <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-2">{u.label}<ActionForm action={reopenChoiceAction} hidden={{ id: u.id }} className=""><Submit className="btn btn-quiet btn-sm">Liberar nova escolha</Submit></ActionForm></li>)}</ul></Panel>}
      {rows.length ? <ul className="grid gap-2">{rows.map(({ s, who }) => <li key={s.id}><details className="rounded-xl border border-line bg-surface px-4"><summary className="flex min-h-13 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2"><span><span className="font-display text-lg">{s.identifier}</span> <span className="text-sm text-muted">{KIND[s.kind]}{s.size && `, ${s.size}`}. {floorLabel(s.floor)}. {[s.apartmentId && unit.get(s.apartmentId)?.label, peopleOf(s, who)].filter(Boolean).join(". ")}</span></span><StatusBadge status={status.get(s.id) ?? "busy"} /></summary><div className="border-t border-line py-4">{edit && s.apartmentId && unit.get(s.apartmentId)?.chosen && <ActionForm action={reopenChoiceAction} hidden={{ id: s.apartmentId }} confirm="Desfazer o vínculo e deixar o morador escolher de novo?" className="mb-4"><Submit className="btn btn-quiet btn-sm justify-self-start">Liberar nova escolha pelo morador</Submit></ActionForm>}{edit ? form(s) : <p className="text-muted">{s.location || "Sem localização"}</p>}</div></details></li>)}</ul> : <Empty title="Nenhuma vaga cadastrada">No Scenario Campolim, use a importação da planta em Condomínios.</Empty>}</>
  );
}
