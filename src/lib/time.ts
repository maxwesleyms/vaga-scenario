export const TZ = "America/Sao_Paulo";

function offsetMinutes(utc: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric", second: "numeric",
    }).formatToParts(utc).map((p) => [p.type, Number(p.value)]),
  ) as Record<string, number>;
  const local = Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!, parts.second!);
  return Math.round((local - utc.getTime()) / 60_000);
}

/**
 * Converte data e hora locais ("2027-01-15", "08:00") para o instante UTC,
 * usando a base de fusos do sistema. Retorna null se o valor for inválido ou
 * se o horário local não existir (salto de horário de verão).
 */
export function zonedToUtc(date: string, time: string, timeZone = TZ): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!d || !t) return null;
  const wall = Date.UTC(+d[1]!, +d[2]! - 1, +d[3]!, +t[1]!, +t[2]!);
  if (new Date(wall).toISOString().slice(0, 10) !== date) return null;
  let utc = new Date(wall - offsetMinutes(new Date(wall), timeZone) * 60_000);
  utc = new Date(wall - offsetMinutes(utc, timeZone) * 60_000);
  const back = toLocalInputs(utc, timeZone);
  return back.date === date && back.time === time ? utc : null;
}

export function toLocalInputs(utc: Date, timeZone = TZ) {
  const s = new Intl.DateTimeFormat("sv-SE", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(utc);
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
}

const fmt = (o: Intl.DateTimeFormatOptions) => (d: Date, timeZone = TZ) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone, ...o }).format(d);

export const formatDate = fmt({ day: "2-digit", month: "2-digit", year: "numeric" });
export const formatTime = fmt({ hour: "2-digit", minute: "2-digit" });
export const formatDateTime = (d: Date, tz = TZ) => `${formatDate(d, tz)} às ${formatTime(d, tz)}`;
export const formatPeriod = (a: Date, b: Date, tz = TZ) =>
  formatDate(a, tz) === formatDate(b, tz)
    ? `${formatDate(a, tz)}, ${formatTime(a, tz)} às ${formatTime(b, tz)}`
    : `${formatDateTime(a, tz)} até ${formatDateTime(b, tz)}`;
