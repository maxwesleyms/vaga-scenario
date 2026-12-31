import { toLocalInputs, zonedToUtc } from "./time";
/** Período do relatório em datas locais, inclusive nas pontas. Padrão: últimos 30 dias. */
export function reportPeriod(de?: unknown, ate?: unknown, now = Date.now()) {
  const day = (t: number) => toLocalInputs(new Date(t)).date;
  const ok = (v: unknown) => (typeof v === "string" && zonedToUtc(v, "12:00") ? v : null);
  const toDay = ok(ate) ?? day(now), fromDay = ok(de) ?? day(now - 30 * 86_400_000);
  return { fromDay, toDay, from: zonedToUtc(fromDay, "00:00")!, to: new Date(zonedToUtc(toDay, "00:00")!.getTime() + 86_400_000) };
}
