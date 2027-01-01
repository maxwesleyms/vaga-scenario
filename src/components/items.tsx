import Link from "next/link";
import type { releases, reservations } from "@/db/schema";
import { formatPeriod } from "@/lib/time";
import { Tilt } from "./motion";
import { Badge, ReservationBadge } from "./ui";

type Row = { release: typeof releases.$inferSelect; reservation: typeof reservations.$inferSelect | null; spot: string; condominium: string; timezone: string; by?: string | null };
export function ReleaseItem({ row: { release: r, reservation, spot, condominium, timezone, by } }: { row: Row }) {
  const ended = r.endsAt <= new Date();
  return (
    <li><Tilt><Link href={`/app/liberacoes/${r.id}`} className="card block no-underline hover:border-brand">
      <span className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-display text-2xl">{spot}</span>
        {r.status === "cancelled" ? <Badge>Cancelada</Badge> : reservation ? <ReservationBadge status={reservation.status === "confirmed" && ended ? "completed" : reservation.status} /> : ended ? <Badge>Encerrada sem uso</Badge> : <Badge tone="text-available">Aguardando confirmação</Badge>}</span>
      <span className="mt-1 block">{formatPeriod(r.startsAt, r.endsAt, timezone)}</span><span className="block text-sm text-muted">{condominium}{by && `. Liberada por ${by}`}</span>
    </Link></Tilt></li>
  );
}
