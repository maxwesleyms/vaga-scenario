import type { SpotPlan } from "@/db/schema";

/**
 * Estacionamento do Scenario Campolim: térreo (folha 102, R03) e 1º pavimento, que
 * os moradores chamam de segundo andar (folha 104, R05). Ambas de 03/04/2020.
 * Coordenadas em metros; origem no canto superior esquerdo da garagem.
 */
export type PlanSpot = { identifier: string; size: "P" | "M" | "G" | null; kind: "resident" | "visitor" | "accessible"; location: string; plan: SpotPlan };

const S = 36.41; // unidades do levantamento por metro
const m = (v: number) => Math.round((v / S) * 100) / 100;
const X0 = 209, Y0 = 97;
const pos = (x: number, y: number, w: number, h: number): SpotPlan => ({ x: m(x - X0), y: m(y - Y0), w, h });
const gid = (n: number) => `G-${String(n).padStart(3, "0")}`;

function row(numbers: number[], xs: number[], y: number, size: "P" | "M" | "G", location: string): PlanSpot[] {
  const h = { P: 4.5, M: 4.75, G: 5 }[size];
  return numbers.map((n, i) => ({ identifier: gid(n), size, kind: "resident", location, plan: pos(xs[i]!, y, 2.3, h) }));
}
const range = (a: number, b: number) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => (a < b ? a + i : a - i));
const RIGHT = [1354, 1438, 1522, 1619, 1703, 1787];
const COVERED = "Térreo, edifício garagem";

export const PLAN_SPOTS: PlanSpot[] = [
  ...row(range(63, 52), [225, 309, 393, 481, 564, 648, 735, 819, 904, 990, 1074, 1158], 104, "P", "Térreo, área descoberta"),
  ...row(range(51, 46), RIGHT, 104, "G", COVERED),
  ...row(range(40, 45), RIGHT, 473, "M", COVERED),
  ...row(range(39, 34), RIGHT, 646, "M", COVERED),
  ...row(range(28, 33), RIGHT, 1008, "M", COVERED),
  ...row(range(27, 22), RIGHT, 1181, "M", COVERED),
  ...row(range(1, 6), [281, 365, 452, 537, 624, 708], 1198, "P", "Térreo, área descoberta"),
  ...row(range(7, 10), [813, 897, 981, 1091], 1198, "P", COVERED),
  ...[846, 945, 1088].map((x, i): PlanSpot => ({ identifier: gid(11 + i), size: "G", kind: "accessible", location: COVERED, plan: pos(x, 1543, 2.5, 5) })),
  ...row(range(14, 21), [1179, 1263, 1355, 1439, 1522, 1621, 1704, 1788], 1543, "G", COVERED),
  ...[663, 747, 967, 1051].map((y, i): PlanSpot => ({ identifier: `V-0${i + 1}`, size: "P", kind: "visitor", location: "Térreo, acesso pela Rua Francisco Rodrigues", plan: pos(-15, y, 4.5, 2.3) })),
  { identifier: "V-PCD", size: "G", kind: "accessible", location: "Térreo, acesso pela Rua Francisco Rodrigues", plan: pos(-33, 834, 5, 2.4) },
];

/* ---------- Segundo piso (folha 104): vagas 64 a 99, cota 103,73 ---------- */

// Medidas em pontos do PDF a 144 dpi (1:100), amarradas ao pilar P24, comum às duas folhas.
const up = (x: number, y: number, h: number): SpotPlan => ({ x: Math.round(((x - 2618) / 56.69 + 31.34) * 100) / 100, y: Math.round(((y - 252) / 56.69 + 0.19) * 100) / 100, w: 2.3, h });
const upper = (numbers: number[], xs: number[], y: number, size: "M" | "G"): PlanSpot[] =>
  numbers.map((n, i) => ({ identifier: gid(n), size, kind: "resident", location: "2º piso, acesso pela rampa", plan: up(xs[i]!, y, size === "G" ? 5 : 4.75) }));
const EAST = [3034, 3164, 3294, 3425];
export const PLAN_UPPER_SPOTS: PlanSpot[] = [
  ...upper(range(64, 70), [1796, 1926, 2057, 2216, 2346, 2476, 2633], 1940, "M"),
  ...upper([71], [2629], 1466, "M"), ...upper([72], [2629], 1145, "M"), ...upper([73], [2629], 825, "M"),
  ...upper(range(74, 80), [2627, 2757, 2887, 3024, 3154, 3284, 3415], 246, "G"),
  ...upper(range(84, 81), EAST, 825, "M"),
  ...upper(range(85, 88), EAST, 1095, "M"),
  ...upper(range(92, 89), EAST, 1664, "G"),
  ...upper(range(99, 93), [2065, 2215, 2345, 2475, 2627, 2757, 2888], 2506, "M"),
];
/** Vagas paralelas ao corredor: a entrada é pela lateral. */
export const PLAN_PARALLEL = ["G-071", "G-072", "G-073"];
/** Laje do segundo piso, em dois retângulos, e a caixa da escada. */
export const PLAN_DECK: SpotPlan[] = [{ x: 31.2, y: 0, w: 17.4, h: 44.9 }, { x: 16.15, y: 28.7, w: 15.05, h: 16.2 }, { x: 28.4, y: 0, w: 2.8, h: 6.5 }];
export const PLAN_ROOMS = [{ name: "Academia", x: 40.7, y: 30.3, w: 7.9, h: 7.8 }, { name: "Squash", x: 39.3, y: 38.3, w: 9.3, h: 6.5 }];
export const PLAN_UPPER_BOUNDS: SpotPlan = { x: 15.2, y: -0.6, w: 34.2, h: 46.2 };
/** Rampa: 15,91 m a 20,30%, do portão da rua até o segundo piso. */
export const PLAN_RAMP = { x: 0.25, y: 40.2, w: 15.9, h: 4.5, rise: 3.23 };

export const PLAN_TOWER: SpotPlan = { x: m(153 - X0), y: m(490 - Y0), w: m(1158 - 153), h: m(1139 - 490) };
export const PLAN_ROOF: SpotPlan = { x: m(1350 - X0), y: 0, w: m(1877 - 1350), h: m(1730 - 97) };
export const PLAN_PILLARS = [1350, 1611, 1877].flatMap((x) => [104, 502, 789, 1198, 1328, 1725].map((y) => ({ x: m(x - X0), y: m(y - Y0) })));
export const PLAN_BOUNDS: SpotPlan = { x: -7, y: -0.6, w: 54, h: 46 };

export type MapSpot = { id: string; identifier: string; floor?: number; plan: SpotPlan | null; status: import("./status").SpotStatus; mine?: boolean };

/** 0 = térreo. O número segue o costume do prédio: o piso logo acima do térreo é o 2º. */
export const floorLabel = (n: number) => (n === 0 ? "Térreo" : n > 0 ? `${n + 1}º piso` : `${-n}º subsolo`);
export const floorsOf = (spots: { floor?: number }[]) => [...new Set(spots.map((s) => s.floor ?? 0))].sort((a, b) => a - b);

/** Folha da planta que corresponde ao andar: 0 térreo, 1 segundo piso, null sem planta. */
export type Sheet = 0 | 1 | null;
export const sheetOf = (spots: { plan: SpotPlan | null }[], floor: number): Sheet => ((floor === 0 || floor === 1) && spots.some((s) => s.plan) ? floor : null);

/**
 * Posiciona as vagas de um andar. As que não têm posição em planta recebem uma disposição
 * ILUSTRATIVA: no edifício garagem, sobre a projeção do térreo (`overGarage`), ou em fileiras de 10.
 */
export function layoutSpots<T extends { plan: SpotPlan | null }>(spots: T[], overGarage = false): (T & { plan: SpotPlan })[] {
  const placed = spots.filter((s): s is T & { plan: SpotPlan } => Boolean(s.plan));
  const cols = overGarage ? Math.max(6, Math.ceil(spots.length / 6)) : 10, x0 = overGarage ? PLAN_ROOF.x + 0.3 : 0;
  const top = placed.length ? PLAN_BOUNDS.y + PLAN_BOUNDS.h + 4 : 0.2;
  const loose = spots.filter((s) => !s.plan).map((s, i) => {
    const r = Math.floor(i / cols);
    return { ...s, plan: { x: x0 + (i % cols) * 2.35, y: top + r * 4.85 + Math.ceil(r / 2) * 5.4, w: 2.3, h: 4.75 } };
  });
  return [...placed, ...loose];
}
