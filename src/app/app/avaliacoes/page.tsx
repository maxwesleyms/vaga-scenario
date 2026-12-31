import { RatingPrompt } from "@/components/rating";
import { Empty, PageHead, Stars } from "@/components/ui";
import { formatDate, formatPeriod } from "@/lib/time";
import { reservationToken } from "@/server/crypto";
import { pendingRatings, receivedRatings } from "@/server/queries";
import { requireUser } from "@/server/session";

export const metadata = { title: "Avaliações" };
export default async function Page() {
  const id = (await requireUser()).user.id;
  const [pending, received] = await Promise.all([pendingRatings(id), receivedRatings(id)]);
  const avg = received.length ? received.reduce((s, r) => s + r.score, 0) / received.length : 0;
  const first = pending.find((p) => p.state === "open")?.id;
  return (
    <><PageHead title="Avaliações" />
      {pending.length > 0 && <section className="mb-10"><h2 className="mb-3">Esperando sua avaliação</h2><ul className="grid gap-3 md:grid-cols-2">{pending.map((p) => <li key={p.id} className="card flex flex-wrap items-center justify-between gap-4"><span><span className="font-display text-2xl">{p.spot}</span><br /><span className="text-muted">{formatPeriod(p.startsAt, p.endsAt, p.timezone)}</span></span><RatingPrompt id={p.id} rater={p.rater} token={p.rater === "guest" ? reservationToken(p.id) : undefined} spot={p.spot} auto={p.id === first} /></li>)}</ul></section>}
      <section><h2 className="mb-3">Recebidas nas suas vagas</h2>
        {received.length ? <><p className="mb-4"><Stars score={avg} /> {avg.toFixed(1).replace(".", ",")} em {received.length} {received.length === 1 ? "avaliação" : "avaliações"}</p><ul className="divide-y divide-line">{received.map((r) => <li key={r.id} className="py-4"><p className="flex flex-wrap justify-between gap-2"><Stars score={r.score} /><span className="text-sm text-muted">{r.spot}, {formatDate(r.at)}</span></p>{r.comment && <p className="mt-1 whitespace-pre-line">{r.comment}</p>}</li>)}</ul></> : <Empty title="Nenhuma avaliação recebida" />}</section></>
  );
}
