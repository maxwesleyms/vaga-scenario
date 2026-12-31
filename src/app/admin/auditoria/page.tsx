import { Pager, pageOf } from "@/components/admin";
import { Empty, PageHead } from "@/components/ui";
import { formatDateTime } from "@/lib/time";
import { listAudit, PAGE } from "@/server/admin-queries";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Auditoria" };
export default async function Page({ searchParams }: PageProps<"/admin/auditoria">) {
  const a = await requireAdmin("auditoria.ver"), page = pageOf((await searchParams).p), rows = await listAudit(a, page);
  return (
    <><PageHead title="Auditoria">Registros que não podem ser editados pela aplicação.</PageHead>
      {rows.length ? <table className="table stack"><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Recurso</th><th>Condomínio</th></tr></thead><tbody>{rows.slice(0, PAGE).map(({ log: l, actor, condo }) => <tr key={l.id}><td data-label="Quando">{formatDateTime(l.createdAt)}</td><td data-label="Quem">{actor ?? "Visitante ou sistema"}</td><td data-label="Ação">{l.action.replace(/_/g, " ")}</td><td data-label="Recurso">{l.resource.replace(/_/g, " ")}{l.resourceId && <span className="text-muted"> {l.resourceId.slice(0, 8)}</span>}</td><td data-label="Condomínio">{condo ?? "–"}</td></tr>)}</tbody></table> : <Empty title="Nenhum registro" />}
      <Pager page={page} more={rows.length > PAGE} path="/admin/auditoria" /></>
  );
}
