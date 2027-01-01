import { formatDate, formatTime, toLocalInputs, TZ, zonedToUtc } from "./time";

/** Um dia (ou uma sequência de dias inteiros) com a parte livre em fração de 0 a 1. */
export type DayBar = { key: string; label: string; from: number; to: number; text: string };

const nextDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const weekday = (d: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "long" }).format(new Date(`${d}T12:00:00Z`));

/** Divide o período oferecido em dias do calendário local. Dias inteiros seguidos viram uma linha só. */
export function dayBars(start: Date, end: Date, tz = TZ): DayBar[] {
  const out: (DayBar & { day: string })[] = [];
  for (let day = toLocalInputs(start, tz).date; ; day = nextDay(day)) {
    // Meia-noite pode não existir na virada do horário de verão.
    const open = zonedToUtc(day, "00:00", tz) ?? zonedToUtc(day, "01:00", tz)!, close = zonedToUtc(nextDay(day), "00:00", tz) ?? zonedToUtc(nextDay(day), "01:00", tz)!;
    if (open >= end) break;
    const at = (t: Date) => Math.min(1, Math.max(0, (t.getTime() - open.getTime()) / (close.getTime() - open.getTime())));
    const from = at(start), to = at(end), full = from === 0 && to === 1;
    const label = `${weekday(day)}, ${formatDate(open, tz)}`, last = out.at(-1);
    if (full && last && last.from === 0 && last.to === 1) { last.label = `${last.label.split(" até ")[0]} até ${formatDate(open, tz)}`; last.text = "Disponível nestes dias inteiros"; continue; }
    out.push({ key: day, day, label, from, to, text: full ? "Disponível o dia inteiro" : `Disponível das ${from ? formatTime(start, tz) : "00:00"} às ${to < 1 ? formatTime(end, tz) : "24:00"}` });
  }
  return out;
}
