import { hideRatingAction } from "@/actions/admin";
import { ActionForm, Submit } from "@/components/form";
import { Empty, PageHead, Stars, Stat } from "@/components/ui";
import { formatDate } from "@/lib/time";
import { canAnywhere } from "@/server/access";
import { ratingsOverview } from "@/server/admin-queries";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Avaliações" };
export default async function Page() {
  const a = await requireAdmin("avaliacoes.ver"), { dist, rows } = await ratingsOverview(a);
  const total = dist.reduce((s, d) => s + d.n, 0), avg = total ? dist.reduce((s, d) => s + d.n * d.score, 0) / total : 0, happy = total ? Math.round((dist.filter((d) => d.score >= 4).reduce((s, d) => s + d.n, 0) / total) * 100) : 0;
  return (
    <><PageHead title="Avaliações">Os comentários aparecem sem identificar quem escreveu.</PageHead>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3"><Stat label="Nota média" value={total ? avg.toFixed(1).replace(".", ",") : "–"} /><Stat label="Avaliações" value={total} /><Stat label="Satisfeitos (4 ou 5)" value={total ? `${happy}%` : "–"} /></dl>
      {total > 0 && <table className="table mt-6 max-w-sm"><thead><tr><th>Nota</th><th>Quantidade</th></tr></thead><tbody>{[5, 4, 3, 2, 1].map((s) => <tr key={s}><td><Stars score={s} /></td><td className="tabular-nums">{dist.find((d) => d.score === s)?.n ?? 0}</td></tr>)}</tbody></table>}
      <h2 className="mt-8 mb-3">Comentários e sugestões</h2>
      {rows.length ? <ul className="divide-y divide-line">{rows.map((r) => <li key={r.id} className="grid gap-2 py-4"><p className="flex flex-wrap justify-between gap-2"><Stars score={r.score} /><span className="text-sm text-muted">{r.condo}, {formatDate(r.at)}. {r.rater === "guest" ? "Quem usou" : "Quem cedeu"}</span></p><p className={`whitespace-pre-line ${r.hidden ? "text-muted line-through" : ""}`}>{r.comment}</p>{canAnywhere(a, "avaliacoes.moderar") && <ActionForm action={hideRatingAction} hidden={{ id: r.id, hidden: r.hidden ? "0" : "1" }} className="" quiet><Submit className="btn btn-quiet btn-sm">{r.hidden ? "Exibir novamente" : "Ocultar do morador"}</Submit></ActionForm>}</li>)}</ul> : <Empty title="Nenhum comentário ainda" />}</>
  );
}
