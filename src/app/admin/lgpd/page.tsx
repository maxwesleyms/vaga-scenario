import { desc } from "drizzle-orm";
import { lgpdStatusAction } from "@/actions/admin";
import { ActionForm, Select, Submit } from "@/components/form";
import { Empty, PageHead } from "@/components/ui";
import { db } from "@/db";
import { lgpdRequests } from "@/db/schema";
import { formatDateTime } from "@/lib/time";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Solicitações LGPD" };
export default async function Page() {
  await requireAdmin("lgpd.atender");
  const rows = await db.select().from(lgpdRequests).orderBy(desc(lgpdRequests.createdAt)).limit(200);
  return (
    <><PageHead title="Solicitações LGPD">Confirme a identidade do titular antes de responder por e-mail.</PageHead>
      {rows.length ? <ul className="grid gap-3">{rows.map((r) => <li key={r.id} className="card"><p className="flex flex-wrap justify-between gap-2"><span className="font-medium">{r.protocol}</span><span className="text-sm text-muted">{formatDateTime(r.createdAt)}</span></p><p className="text-muted">{r.name}, {r.email}. Tipo: {r.kind}</p><p className="my-3 break-words whitespace-pre-line">{r.message}</p><ActionForm action={lgpdStatusAction} hidden={{ id: r.id }} className="flex flex-wrap items-end gap-3"><Select label="Situação" name="status" defaultValue={r.status}><option value="open">Aberta</option><option value="in_progress">Em atendimento</option><option value="closed">Encerrada</option></Select><Submit className="btn btn-quiet">Salvar</Submit></ActionForm></li>)}</ul> : <Empty title="Nenhuma solicitação" />}</>
  );
}
