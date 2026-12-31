import type { SpotPlan } from "@/db/schema";
import { PLAN_BOUNDS as B, PLAN_SPOTS, PLAN_TOWER as T } from "@/lib/plan";

/** Croqui da planta com a vaga em destaque. Não informa a situação das demais. */
export function SpotLocation({ plan, identifier }: { plan: SpotPlan; identifier: string }) {
  const cx = plan.x + plan.w / 2, cy = plan.y + plan.h / 2;
  return (
    <figure className="mt-5">
      <svg viewBox={`${B.x} ${B.y - 1} ${B.w} ${B.h + 1}`} role="img" aria-label={`Planta do térreo com a vaga ${identifier} em destaque`} className="w-full rounded-xl bg-sunken p-2">
        <rect x={T.x} y={T.y} width={T.w} height={T.h} fill="var(--surface)" stroke="var(--line)" strokeWidth=".15" />
        <text x={T.x + T.w / 2} y={T.y + T.h / 2} textAnchor="middle" fontSize="1.8" fill="var(--muted)">Torre</text>
        {PLAN_SPOTS.map((s) => <rect key={s.identifier} x={s.plan.x} y={s.plan.y} width={s.plan.w} height={s.plan.h} fill="none" stroke="var(--muted)" strokeOpacity=".5" strokeWidth=".1" />)}
        <rect x={plan.x} y={plan.y} width={plan.w} height={plan.h} fill="var(--accent)" stroke="var(--ink)" strokeWidth=".25" />
        <circle cx={cx} cy={cy} r="4.2" fill="none" stroke="var(--brand)" strokeWidth=".35" />
        <text x={-6} y={18.5} fontSize="1.4" fill="var(--muted)">Rua</text>
      </svg>
      <figcaption className="mt-1.5 text-sm text-muted">Posição da vaga no térreo.</figcaption>
    </figure>
  );
}
