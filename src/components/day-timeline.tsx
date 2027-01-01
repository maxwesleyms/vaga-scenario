import { CircleCheck, CircleX } from "lucide-react";
import { dayBars } from "@/lib/timeline";

const pct = (n: number) => `${n * 100}%`;
/** Linha do tempo do dia: verde quando a vaga está disponível, vermelho fora do período. A cor nunca vai sozinha. */
export function DayTimeline({ start, end, timeZone }: { start: Date; end: Date; timeZone: string }) {
  const bars = dayBars(start, end, timeZone);
  return (
    <section aria-label="Linha do tempo da vaga" className="grid gap-4">
      {bars.map((b) => (
        <div key={b.key}>
          <p className="flex flex-wrap justify-between gap-x-4 text-sm"><span className="font-medium first-letter:uppercase">{b.label}</span><span className="text-available">{b.text}</span></p>
          <div aria-hidden className="mt-1.5 flex h-9 overflow-hidden rounded-lg text-sm font-medium text-surface">
            {([["busy", 0, b.from], ["available", b.from, b.to], ["busy", b.to, 1]] as const).map(([k, x, y], i) => y > x && (
              <span key={i} data-part={k} style={{ width: pct(y - x) }} className={`grid place-items-center overflow-hidden whitespace-nowrap ${k === "busy" ? "bg-busy" : "bg-available"}`}>{y - x >= 0.3 && (k === "busy" ? "Indisponível" : "Disponível")}</span>))}
          </div>
          <div aria-hidden className="mt-1 flex justify-between text-xs text-muted tabular-nums">{["0h", "6h", "12h", "18h", "24h"].map((h) => <span key={h}>{h}</span>)}</div>
        </div>
      ))}
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm"><span className="inline-flex items-center gap-1.5 text-available"><CircleCheck size={16} aria-hidden />Disponível para você</span><span className="inline-flex items-center gap-1.5 text-busy"><CircleX size={16} aria-hidden />Indisponível: não use a vaga</span></p>
    </section>
  );
}
