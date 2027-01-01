import type { SpotPlan } from "@/db/schema";
import { PLAN_BOUNDS, PLAN_DECK, PLAN_SPOTS, PLAN_TOWER as T, PLAN_UPPER_BOUNDS, PLAN_UPPER_SPOTS } from "@/lib/plan";

/** Croqui da planta com a vaga em destaque. Não informa a situação das demais. */
export function SpotLocation({ plan, identifier, floor, route }: { plan: SpotPlan; identifier: string; floor: number; route?: { x: number; y: number }[] }) {
  const upper = floor === 1, sheet = upper ? PLAN_UPPER_BOUNDS : PLAN_BOUNDS,
    // Com o trajeto, o desenho começa na rua.
    B = route ? { ...sheet, x: -11, w: sheet.x + sheet.w + 11 } : sheet, where = upper ? "segundo piso" : "térreo", tx = (Math.max(T.x, B.x) + T.x + T.w) / 2;
  const cx = plan.x + plan.w / 2, cy = plan.y + plan.h / 2;
  return (
    <figure className="mt-5">
      <svg viewBox={`${B.x} ${B.y - 1} ${B.w} ${B.h + 1}`} role="img" aria-label={`Planta do ${where} com a vaga ${identifier} em destaque${route ? " e o caminho desde a rua" : ""}`} className="w-full rounded-xl bg-sunken p-2">
        {upper && PLAN_DECK.map((d) => <rect key={d.x} x={d.x} y={d.y} width={d.w} height={d.h} fill="var(--surface)" />)}
        <rect x={T.x} y={T.y} width={T.w} height={T.h} fill="var(--surface)" stroke="var(--line)" strokeWidth=".15" />
        <text x={tx} y={T.y + T.h / 2} textAnchor="middle" fontSize="1.8" fill="var(--muted)">Torre</text>
        {(upper ? PLAN_UPPER_SPOTS : PLAN_SPOTS).map((s) => <rect key={s.identifier} x={s.plan.x} y={s.plan.y} width={s.plan.w} height={s.plan.h} fill="none" stroke="var(--muted)" strokeOpacity=".5" strokeWidth=".1" />)}
        {route && <><polyline points={route.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="var(--brand)" strokeWidth=".6" strokeLinejoin="round" strokeLinecap="round" /><circle cx={route[0]!.x} cy={route[0]!.y} r=".9" fill="var(--brand)" /></>}
        <rect x={plan.x} y={plan.y} width={plan.w} height={plan.h} fill="var(--accent)" stroke="var(--ink)" strokeWidth=".25" />
        <circle cx={cx} cy={cy} r="4.2" fill="none" stroke="var(--brand)" strokeWidth=".35" />
        {upper ? <text x={18.8} y={42.8} textAnchor="middle" fontSize="1.4" fill="var(--muted)">Rampa</text> : <text x={-6} y={18.5} fontSize="1.4" fill="var(--muted)">Rua</text>}
      </svg>
      <figcaption className="mt-1.5 text-sm text-muted">Posição da vaga no {where}.{upper && " O acesso de carro é pela rampa."}</figcaption>
    </figure>
  );
}
