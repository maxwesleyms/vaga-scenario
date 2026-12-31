"use client";
import { Box, Map as MapIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { Component, type ReactNode, useMemo, useState, useSyncExternalStore } from "react";
import { layoutSpots, type MapSpot, PLAN_BOUNDS, PLAN_TOWER } from "@/lib/plan";
import { STATUS, type SpotStatus } from "@/lib/status";
import { useDark, useReduced } from "./preferences";
import { STATUS_ICON, StatusBadge } from "./ui";

const Garage3D = dynamic(() => import("./garage-3d"), { ssr: false, loading: () => null });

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

class Guard extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

const FILL: Record<SpotStatus, string> = { available: "var(--available)", busy: "var(--busy)", upcoming: "var(--upcoming)", reserved: "var(--reserved)", inactive: "var(--inactive)" };

export function GarageMap({ spots, className = "h-[340px] sm:h-[460px]", details = true, tall }: { spots: MapSpot[]; className?: string; details?: boolean; tall?: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const dark = useDark(), reduced = useReduced();
  const view = useSyncExternalStore(sub, () => (!can3d() ? "none" : pref() === "2d" ? "2d" : "3d"), () => "2d");
  const placed = useMemo(() => layoutSpots(spots), [spots]);
  const hasPlan = spots.some((s) => s.plan);
  const bounds = useMemo(() => {
    const xs = placed.flatMap((s) => [s.plan.x, s.plan.x + s.plan.w]), ys = placed.flatMap((s) => [s.plan.y, s.plan.y + s.plan.h]);
    if (hasPlan) { xs.push(PLAN_BOUNDS.x, PLAN_BOUNDS.x + PLAN_BOUNDS.w); ys.push(PLAN_BOUNDS.y, PLAN_BOUNDS.y + PLAN_BOUNDS.h); }
    const x = Math.min(...xs) - 1, y = Math.min(...ys) - 1;
    return { x, y, w: Math.max(...xs) + 1 - x, h: Math.max(...ys) + 1 - y };
  }, [placed, hasPlan]);
  const cur = spots.find((s) => s.id === selected);
  if (!spots.length) return null;

  const plan = (
    <svg viewBox={`${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`} className="size-full" aria-hidden>
      {hasPlan && <g><rect {...{ x: PLAN_TOWER.x, y: PLAN_TOWER.y, width: PLAN_TOWER.w, height: PLAN_TOWER.h }} fill="var(--sunken)" stroke="var(--line)" strokeWidth=".15" /><text x={PLAN_TOWER.x + PLAN_TOWER.w / 2} y={PLAN_TOWER.y + PLAN_TOWER.h / 2} textAnchor="middle" fontSize="1.6" fill="var(--muted)">Torre</text></g>}
      {placed.map((s) => {
        const { x, y, w, h } = s.plan, on = s.id === selected;
        return (
          <g key={s.id} onClick={() => setSelected(s.id)} className="cursor-pointer">
            <rect x={x} y={y} width={w} height={h} fill={FILL[s.status]} fillOpacity={on ? 0.55 : 0.2} stroke={FILL[s.status]} strokeWidth={on || s.mine ? 0.3 : 0.12} strokeDasharray={s.status === "upcoming" ? ".5 .3" : undefined} />
            <text x={x + w / 2} y={y + h / 2 + 0.4} textAnchor="middle" fontSize="1.15" fill="var(--ink)" fontFamily="var(--font-display)">{s.identifier.replace(/^G-0*/, "")}</text>
          </g>
        );
      })}
    </svg>
  );
  const setView = (v: string) => { document.cookie = `vc_view=${v}; path=/; max-age=31536000; samesite=lax`; window.dispatchEvent(new Event("vc-view")); };

  return (
    <section aria-label="Mapa da garagem" data-tour="mapa">
      <div className={`relative ${className}`}>
        {view === "3d" ? <Guard fallback={plan}><Garage3D spots={placed} bounds={bounds} selected={selected} onSelect={setSelected} dark={dark} animate={!reduced} hasPlan={hasPlan} /></Guard> : plan}
        {view !== "none" && (
          <button type="button" onClick={() => setView(view === "3d" ? "2d" : "3d")} className={`btn btn-quiet btn-sm absolute right-2 ${tall ? "bottom-2" : "top-2"}`}>
            {view === "3d" ? <><MapIcon size={18} aria-hidden />Ver planta</> : <><Box size={18} aria-hidden />Ver em 3D</>}
          </button>
        )}
      </div>
      {details && <>
        <div aria-live="polite" className="min-h-14 border-t border-line px-1 py-3">
          {cur ? <p className="flex flex-wrap items-center gap-x-4 gap-y-1"><strong className="font-display text-xl font-medium">Vaga {cur.identifier}</strong><StatusBadge status={cur.status} />{cur.mine && <span className="text-sm text-muted">Sua vaga</span>}</p>
            : <p className="text-muted">Toque em uma vaga para ver a situação.</p>}
        </div>
        <Legend spots={spots} />
        <details className="mt-2">
          <summary className="flex min-h-11 items-center text-brand underline underline-offset-4">Ver vagas em lista</summary>
          <ul className="grid gap-x-6 sm:grid-cols-2">{spots.map((s) => <li key={s.id} className="flex justify-between gap-3 border-b border-line py-2"><span>{s.identifier}</span><StatusBadge status={s.status} /></li>)}</ul>
        </details>
      </>}
    </section>
  );
}

export function Legend({ spots }: { spots: MapSpot[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
      {(Object.keys(STATUS) as SpotStatus[]).map((k) => {
        const Icon = STATUS_ICON[k], n = spots.filter((s) => s.status === k).length;
        return <li key={k} className="inline-flex items-center gap-1.5"><Icon size={16} color={FILL[k]} aria-hidden />{STATUS[k].label} <span className="text-muted tabular-nums">{n}</span></li>;
      })}
    </ul>
  );
}
