import Link from "next/link";
import { DayTimeline } from "@/components/day-timeline";
import { Empty, PageHead } from "@/components/ui";
import { formatPeriod } from "@/lib/time";
import { communityReleases } from "@/server/queries";
import { requireUser } from "@/server/session";

export const metadata = { title: "Usar uma vaga" };
export default async function Page() {
  const rows = await communityReleases(await requireUser());
  return (
    <>
      <PageHead title="Usar uma vaga">Vagas que outros moradores ofereceram ao condomínio. Cada pessoa pode usar uma vaga por vez.</PageHead>
      {rows.length ? <ul className="grid items-start gap-4 md:grid-cols-2">{rows.map(({ release: r, spot, location, condo, busy }) => (
        <li key={r.id} className="card"><p className="font-display text-3xl font-light">{spot}</p><p className="mt-1 font-medium">{formatPeriod(r.startsAt, r.endsAt, condo.timezone)}</p><p className="text-muted">{condo.name}{location && `. ${location}`}</p><div className="mt-4"><DayTimeline start={r.startsAt} end={r.endsAt} timeZone={condo.timezone} /></div>{r.notes && <p className="mt-3 whitespace-pre-line text-muted">{r.notes}</p>}
          {busy ? <p className="mt-4">Você já tem uma vaga reservada neste período. <Link className="link" href="/app/reservas">Ver minha reserva</Link></p> : <Link href={`/app/disponiveis/${r.id}`} className="btn btn-primary mt-4">Usar esta vaga</Link>}</li>))}</ul> : <Empty title="Nenhuma vaga oferecida no momento">Quem libera uma vaga pode escolher mostrá-la aqui. <Link className="link" href="/app/vagas/liberar">Liberar a minha</Link></Empty>}
    </>
  );
}
