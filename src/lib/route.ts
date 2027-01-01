import type { SpotPlan } from "@/db/schema";
import { PLAN_PARALLEL, PLAN_RAMP, PLAN_SPOTS, PLAN_UPPER_SPOTS } from "./plan";

/**
 * Trajeto do carro, da rua até a vaga, pelos corredores das folhas 102 (térreo) e 104 (2º piso).
 * As plantas mostram duas entradas de veículos na Rua Francisco Rodrigues: uma dá no térreo; a outra, na rampa.
 */
export type RoutePoint = { x: number; y: number; z: number };
export type Route = { upper: boolean; points: RoutePoint[]; length: number; steps: { text: string; at: number }[] };

type P = { x: number; y: number; say?: (turn: string, ahead: string) => string };
const STREET = -9.6, LANE = 7.8, MIDDLE = 22.4, LAST = 37.2, LINK = 28.7, UP_LINK = 36.3, RAMP_Y = PLAN_RAMP.y + PLAN_RAMP.h / 2;
const dist = (a: P, b: P) => Math.hypot(b.x - a.x, b.y - a.y);
const about = (m: number) => `cerca de ${Math.max(5, Math.round(m / 5) * 5)} m`;

function ground(id: string, cx: number, cy: number): P[] {
  const spot: P = { x: cx, y: cy };
  if (cx < 0) return [{ x: STREET, y: cy - 12 }, { x: STREET, y: cy, say: () => `A vaga ${id} fica na frente do prédio, voltada para a Rua Francisco Rodrigues, entre as duas entradas de veículos. Não é preciso passar pelo portão.` }, spot];
  const aisle = cy < 15 ? LANE : cy < 30 ? MIDDLE : LAST;
  const arrive = (turn: string) => `A vaga ${id} fica à sua ${turn}.`;
  const start: P[] = [{ x: STREET, y: LANE, say: () => "Na Rua Francisco Rodrigues, de frente para o prédio, use a entrada de veículos da esquerda." }, { x: 0, y: LANE, say: (_, d) => `Passe o portão e siga em frente por ${d}.` }];
  return aisle === LANE ? [...start, { x: cx, y: LANE, say: arrive }, spot]
    : [...start, { x: LINK, y: LANE, say: (t, d) => `Vire à ${t}, entre a torre e o edifício garagem, e siga por ${d}.` }, { x: LINK, y: aisle, say: (t, d) => `Vire à ${t} no ${aisle === MIDDLE ? "corredor do meio" : "último corredor"} e siga por ${d}.` }, { x: cx, y: aisle, say: arrive }, spot];
}

function upper(id: string, cx: number, cy: number): P[] {
  const spot: P = { x: cx, y: cy }, arrive = (turn: string) => `A vaga ${id} fica à sua ${turn}.`;
  const start: P[] = [{ x: STREET, y: RAMP_Y, say: () => "Na Rua Francisco Rodrigues, de frente para o prédio, use a entrada de veículos da direita." }, { x: PLAN_RAMP.x, y: RAMP_Y, say: () => "Passe o portão e suba a rampa até o 2º piso." }];
  if (cy < 36 && cx < 21) return [...start, { x: cx, y: RAMP_Y, say: (t) => `No alto da rampa, vire à ${t}. A vaga ${id} fica logo em frente.` }, spot];
  start.push({ x: 18.9, y: RAMP_Y, say: (t) => `No alto da rampa, vire à ${t} e entre no corredor.` });
  const hall = (to: number): P => ({ x: 18.9, y: LAST, say: (t) => `Vire à ${t} e siga por ${about(to - 18.9)}.` });
  if (cy > 36 || (cy > 30.5 && cx < 35)) return [...start, hall(cx), { x: cx, y: LAST, say: arrive }, spot];
  const turn: P = { x: UP_LINK, y: LAST, say: (t, d) => `Vire à ${t} e siga por ${d}.` };
  if (PLAN_PARALLEL.includes(id)) return [...start, hall(UP_LINK), turn, { x: UP_LINK, y: cy + 5.5, say: (t) => `A vaga ${id} fica à sua ${t}, paralela ao corredor.` }, { x: cx, y: cy + 1 }, spot];
  const aisle = cy < 15.05 ? 7.7 : MIDDLE;
  // Sobre o próprio eixo do corredor, a vaga fica em frente.
  if (Math.abs(cx - UP_LINK) < 2) return [...start, hall(cx), { ...turn, x: cx, say: (t, d) => `Vire à ${t} e siga por ${d}. A vaga ${id} fica no fim, em frente.` }, spot];
  return [...start, hall(UP_LINK), turn, { x: UP_LINK, y: aisle, say: (t, d) => `Vire à ${t} e siga por ${d}.` }, { x: cx, y: aisle, say: arrive }, spot];
}

/** Arredonda as esquinas e amostra o caminho a cada meio metro, aproximadamente. */
function smooth(path: P[]) {
  const out: P[] = [path[0]!];
  const line = (b: P) => { const a = out.at(-1)!, n = Math.ceil(dist(a, b) / 0.5); for (let i = 1; i <= n; i++) out.push({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }); };
  path.slice(1, -1).forEach((c, i) => {
    const a = path[i]!, b = path[i + 2]!, r = Math.min(2.8, dist(a, c) / 2, dist(c, b) / 2);
    const toward = (p: P) => ({ x: c.x + ((p.x - c.x) * r) / dist(p, c), y: c.y + ((p.y - c.y) * r) / dist(p, c) }), from = toward(a), to = toward(b);
    line(from);
    for (let k = 1; k <= 10; k++) { const t = k / 10, u = 1 - t; out.push({ x: u * u * from.x + 2 * u * t * c.x + t * t * to.x, y: u * u * from.y + 2 * u * t * c.y + t * t * to.y }); }
  });
  line(path.at(-1)!);
  return out.filter((p, i) => !i || dist(p, out[i - 1]!) > 1e-6);
}
const total = (p: P[]) => p.slice(1).reduce((s, q, i) => s + dist(p[i]!, q), 0);

/** null quando a vaga não está nas plantas: sem planta, não se inventa um caminho. */
export function routeTo(plan: SpotPlan | null, floor: number): Route | null {
  if (!plan || (floor !== 0 && floor !== 1)) return null;
  const known = (floor ? PLAN_UPPER_SPOTS : PLAN_SPOTS).find((s) => Math.abs(s.plan.x - plan.x) < 0.01 && Math.abs(s.plan.y - plan.y) < 0.01);
  if (!known) return null;
  const path = (floor ? upper : ground)(known.identifier, plan.x + plan.w / 2, plan.y + plan.h / 2), flat = smooth(path);
  const length = total(flat), ratio = length / total(path), up = (x: number) => (floor ? Math.min(1, Math.max(0, (x - PLAN_RAMP.x) / PLAN_RAMP.w)) * PLAN_RAMP.rise : 0);
  const steps = path.flatMap((p, i) => {
    if (!p.say) return [];
    const a = path[i - 1], b = path[i + 1]!, cross = a ? (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x) : 0;
    return [{ text: p.say(cross > 0 ? "direita" : "esquerda", about(dist(p, b))), at: Math.max(0, total(path.slice(0, i + 1)) * ratio - (i ? 6 : 0)) }];
  });
  return { upper: floor === 1, points: flat.map(({ x, y }) => ({ x, y, z: up(x) })), length, steps };
}
