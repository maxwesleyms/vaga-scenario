import type { SpotPlan } from "@/db/schema";
import { formatDate, formatTime } from "@/lib/time";
import { DayTimeline } from "./day-timeline";
import { SpotLocation } from "./spot-location";
import { Rows } from "./ui";

/** O que a pessoa confere antes de usar a vaga: horário, lugar e orientações. */
export function SpotSummary({ i }: { i: { spot: string; condominium: string; address?: string; location: string; startsAt: Date; endsAt: Date; timezone: string; notes: string; plan: SpotPlan | null; floor: number } }) {
  return (
    <div className="card" data-tour="vaga">
      <div className="grid grid-cols-2 gap-4" data-tour="horarios">
        {([["Início", i.startsAt], ["Término", i.endsAt]] as const).map(([l, d]) => <p key={l}><span className="text-sm text-muted">{l}</span><br /><span className="font-display text-3xl font-light tabular-nums">{formatTime(d, i.timezone)}</span><br />{formatDate(d, i.timezone)}</p>)}
      </div>
      <div className="mt-4 border-t border-line pt-4"><DayTimeline start={i.startsAt} end={i.endsAt} timeZone={i.timezone} /></div>
      <div className="mt-4 border-t border-line"><Rows items={[["Condomínio", i.condominium], ...(i.address ? [["Endereço", i.address] as [string, string]] : []), ...(i.location ? [["Localização", i.location] as [string, string]] : [])]} /></div>
      {i.notes && <><h2 className="mt-3">Orientações do morador</h2><p className="mt-1 whitespace-pre-line text-muted">{i.notes}</p></>}
      {i.plan && <SpotLocation plan={i.plan} identifier={i.spot} floor={i.floor} />}
    </div>
  );
}
