import { Empty, PageHead, Stat } from "@/components/ui";
import { reportPeriod } from "@/lib/period";
import { report } from "@/server/admin-queries";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Relatórios" };
const dec = (n: number) => n.toFixed(1).replace(".", ",");
export default async function Page({ searchParams }: PageProps<"/admin/relatorios">) {
  const a = await requireAdmin("relatorios.ver"), q = await searchParams, p = reportPeriod(q.de, q.ate), rows = await report(a, p.from, p.to);
  const sum = (k: "total" | "completed" | "cancelled" | "hours") => rows.reduce((s, r) => s + r[k], 0);
  return (
    <><PageHead title="Relatórios">Utilização por vaga, sem dados pessoais.</PageHead>
      <form className="card mb-6 flex flex-wrap items-end gap-3"><label className="grid gap-1.5 text-sm font-medium">De<input className="input" type="date" name="de" defaultValue={p.fromDay} /></label><label className="grid gap-1.5 text-sm font-medium">Até<input className="input" type="date" name="ate" defaultValue={p.toDay} /></label><button className="btn btn-primary">Aplicar</button><a className="btn btn-quiet" download href={`/api/relatorio?de=${p.fromDay}&ate=${p.toDay}`}>Baixar CSV</a></form>
      <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Reservas" value={sum("total")} /><Stat label="Concluídas" value={sum("completed")} /><Stat label="Canceladas" value={sum("cancelled")} /><Stat label="Horas utilizadas" value={dec(sum("hours"))} /></dl>
      {rows.length ? <table className="table stack"><thead><tr><th>Condomínio</th><th>Vaga</th><th>Reservas</th><th>Concluídas</th><th>Canceladas</th><th>Horas</th><th>Nota</th></tr></thead><tbody>{rows.map((r) => <tr key={r.condo + r.spot}><td data-label="Condomínio">{r.condo}</td><td data-label="Vaga">{r.spot}</td><td data-label="Reservas">{r.total}</td><td data-label="Concluídas">{r.completed}</td><td data-label="Canceladas">{r.cancelled}</td><td data-label="Horas">{dec(r.hours)}</td><td data-label="Nota">{r.rating === null ? "–" : dec(r.rating)}</td></tr>)}</tbody></table> : <Empty title="Nenhuma reserva neste período" />}</>
  );
}
