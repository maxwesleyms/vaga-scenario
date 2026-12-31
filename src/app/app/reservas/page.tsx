import Link from "next/link";
import { ReleaseItem } from "@/components/items";
import { Empty, PageHead, ReservationBadge } from "@/components/ui";
import { formatPeriod } from "@/lib/time";
import { reservationToken } from "@/server/crypto";
import { myReleases, myReservations } from "@/server/queries";
import { requireUser } from "@/server/session";

export const metadata = { title: "Reservas" };
export default async function Page() {
  const a = await requireUser();
  const [mine, open] = await Promise.all([myReservations(a.user.id), myReleases(a.user.id, true)]);
  const booked = open.filter((o) => o.reservation), now = new Date();
  return (
    <>
      <PageHead title="Reservas" action={<span className="flex gap-6"><Link className="link inline-flex min-h-11 items-center" href="/app/historico">Histórico</Link><Link className="link inline-flex min-h-11 items-center" href="/app/avaliacoes">Avaliações</Link></span>} />
      <div className="grid items-start gap-8 lg:grid-cols-2">
        <section><h2 className="mb-3">Vagas que vou usar</h2>{mine.length ? <ul className="grid gap-3">{mine.map(({ reservation: r, spot, condominium, timezone }) => (
          <li key={r.id}><Link href={`/r/${reservationToken(r.id)}`} className="card block no-underline hover:border-brand"><span className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-display text-2xl">{spot}</span><ReservationBadge status={r.status === "confirmed" && r.endsAt <= now ? "completed" : r.status} /></span><span className="mt-1 block">{formatPeriod(r.startsAt, r.endsAt, timezone)}</span><span className="block text-sm text-muted">{condominium}</span></Link></li>))}</ul> : <Empty title="Nenhuma reserva"><Link className="link" href="/app/disponiveis">Ver vagas oferecidas</Link></Empty>}</section>
        <section><h2 className="mb-3">Minhas vagas reservadas</h2>{booked.length ? <ul className="grid gap-3">{booked.map((o) => <ReleaseItem key={o.release.id} row={o} />)}</ul> : <Empty title="Ninguém reservou suas vagas ainda" />}</section>
      </div>
    </>
  );
}
