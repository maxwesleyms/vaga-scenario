"use client";
import { Box, Map as MapIcon } from "lucide-react";
import { Component, type ReactNode, useSyncExternalStore } from "react";
import { floorLabel, type MapSpot, PLAN_BOUNDS, PLAN_DECK, PLAN_RAMP, PLAN_ROOMS, PLAN_TOWER, PLAN_UPPER_BOUNDS, type Sheet } from "@/lib/plan";
import type { SpotStatus } from "@/lib/status";

export type Placed = MapSpot & { plan: NonNullable<MapSpot["plan"]> };
export type Bounds = { x: number; y: number; w: number; h: number };
export const FILL: Record<SpotStatus, string> = { available: "var(--available)", busy: "var(--busy)", upcoming: "var(--upcoming)", reserved: "var(--reserved)", inactive: "var(--inactive)" };

/** Aparelho simples, economia de dados ou sem WebGL: abre direto na planta 2D. */
let capable: boolean | undefined;
function can3d() {
  if (capable === undefined) {
    const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      capable = Boolean(gl) && !(n.deviceMemory && n.deviceMemory <= 2) && !n.connection?.saveData;
    } catch { capable = false; }
  }
  return capable;
}
const pref = () => (/(?:^|; )vc_view=(\w+)/.exec(document.cookie)?.[1] ?? "");
const sub = (fn: () => void) => { window.addEventListener("vc-view", fn); return () => window.removeEventListener("vc-view", fn); };
/** "none" = sem suporte a 3D. */
export const useView = () => useSyncExternalStore(sub, () => (!can3d() ? "none" : pref() === "2d" ? "2d" : "3d"), () => "2d");

export function ViewToggle({ view, className = "absolute top-2 right-2", onToggle }: { view: string; className?: string; onToggle?: () => void }) {
  if (view === "none") return null;
  const set = () => { document.cookie = `vc_view=${view === "3d" ? "2d" : "3d"}; path=/; max-age=31536000; samesite=lax`; window.dispatchEvent(new Event("vc-view")); };
  return (
    <button type="button" onClick={onToggle ?? set} className={`btn btn-quiet btn-sm ${className}`}>
      {view === "3d" ? <><MapIcon size={18} aria-hidden />Ver planta</> : <><Box size={18} aria-hidden />Ver em 3D</>}
    </button>
  );
}

export function FloorTabs({ floors, value, onChange }: { floors: number[]; value: number; onChange: (floor: number) => void }) {
  if (floors.length < 2) return null;
  return (
    <div role="group" aria-label="Andar" className="mb-3 flex flex-wrap gap-2">
      {floors.map((f) => <button key={f} type="button" aria-pressed={f === value} onClick={() => onChange(f)} className={`btn btn-sm ${f === value ? "btn-primary" : "btn-quiet"}`}>{floorLabel(f)}</button>)}
    </div>
  );
}
export const SchematicNote = () => <p className="mt-2 text-sm text-muted">Disposição ilustrativa: a planta deste andar não está no sistema. Confira pelo número pintado na vaga.</p>;

export class Guard extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function boundsOf(placed: Placed[], sheet: Sheet): Bounds {
  const xs = placed.flatMap((s) => [s.plan.x, s.plan.x + s.plan.w]), ys = placed.flatMap((s) => [s.plan.y, s.plan.y + s.plan.h]);
  if (sheet !== null) { const p = sheet ? PLAN_UPPER_BOUNDS : PLAN_BOUNDS; xs.push(p.x, p.x + p.w); ys.push(p.y, p.y + p.h); }
  const x = Math.min(...xs) - 1, y = Math.min(...ys) - 1;
  return { x, y, w: Math.max(...xs) + 1 - x, h: Math.max(...ys) + 1 - y };
}

/** Planta 2D de um andar. `link`: texto do apartamento, ligado por uma linha à vaga selecionada. */
export function FloorPlan({ placed, bounds: b, sheet, selected, onSelect, link, picks = [] }: {
  placed: Placed[]; bounds: Bounds; sheet: Sheet; selected: string | null; onSelect: (id: string) => void; link?: string; /** Vagas já escolhidas, todas ligadas ao apartamento. */ picks?: string[];
}) {
  const chosen = link ? placed.filter((s) => picks.includes(s.id)) : [];
  const hasPlan = sheet !== null, tx = (Math.max(PLAN_TOWER.x, b.x) + PLAN_TOWER.x + PLAN_TOWER.w) / 2;
  const from = hasPlan ? { x: tx, y: PLAN_TOWER.y + PLAN_TOWER.h / 2 + 2 } : { x: b.x + b.w / 2, y: b.y - 2.6 };
  const top = link && !hasPlan ? 5 : 0;
  return (
    <svg viewBox={`${b.x} ${b.y - top} ${b.w} ${b.h + top}`} className="size-full" aria-hidden>
      {sheet === 1 && <g>{PLAN_DECK.map((d) => <rect key={d.x} x={d.x} y={d.y} width={d.w} height={d.h} fill="var(--sunken)" />)}
        {PLAN_ROOMS.map((r) => <g key={r.name}><rect x={r.x} y={r.y} width={r.w} height={r.h} fill="var(--surface)" stroke="var(--line)" strokeWidth=".15" /><text x={r.x + r.w / 2} y={r.y + r.h / 2 + 0.4} textAnchor="middle" fontSize="1.3" fill="var(--muted)">{r.name}</text></g>)}
        <text x={18.8} y={42.8} textAnchor="middle" fontSize="1.3" fill="var(--muted)">Rampa</text></g>}
      {sheet === 0 && <g><rect x={PLAN_RAMP.x} y={PLAN_RAMP.y} width={PLAN_RAMP.w} height={PLAN_RAMP.h} fill="var(--sunken)" stroke="var(--line)" strokeWidth=".15" /><text x={PLAN_RAMP.x + PLAN_RAMP.w / 2} y={PLAN_RAMP.y + 2.7} textAnchor="middle" fontSize="1.3" fill="var(--muted)">Rampa para o 2º piso</text></g>}
      {hasPlan && <g><rect x={PLAN_TOWER.x} y={PLAN_TOWER.y} width={PLAN_TOWER.w} height={PLAN_TOWER.h} fill="var(--sunken)" stroke="var(--line)" strokeWidth=".15" /><text x={tx} y={PLAN_TOWER.y + PLAN_TOWER.h / 2 - 1.5} textAnchor="middle" fontSize="1.6" fill="var(--muted)">Torre</text></g>}
      {placed.map((s) => {
        const { x, y, w, h } = s.plan, on = s.id === selected || picks.includes(s.id);
        return (
          <g key={s.id} onClick={() => onSelect(s.id)} className="cursor-pointer">
            <rect x={x} y={y} width={w} height={h} fill={FILL[s.status]} fillOpacity={on ? 0.55 : 0.2} stroke={FILL[s.status]} strokeWidth={on || s.mine ? 0.3 : 0.12} strokeDasharray={s.status === "upcoming" ? ".5 .3" : undefined} />
            <text x={x + w / 2} y={y + h / 2 + 0.4} textAnchor="middle" fontSize="1.15" fill="var(--ink)" fontFamily="var(--font-display)">{s.identifier.replace(/^G-0*/, "")}</text>
          </g>
        );
      })}
      {link && <g className="pointer-events-none">
        {chosen.map((cur) => <line key={cur.id} x1={from.x} y1={from.y} x2={cur.plan.x + cur.plan.w / 2} y2={cur.plan.y + cur.plan.h / 2} pathLength={1} className="draw-line" stroke="var(--brand)" strokeWidth=".4" strokeLinecap="round" />)}
        <rect x={from.x - 5} y={from.y - 1.7} width={10} height={3.4} rx={0.8} fill="var(--brand)" />
        <text x={from.x} y={from.y + 0.6} textAnchor="middle" fontSize="1.7" fill="var(--brand-ink)">{link}</text>
      </g>}
    </svg>
  );
}
