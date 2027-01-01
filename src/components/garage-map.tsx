"use client";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { floorsOf, layoutSpots, type MapSpot, sheetOf } from "@/lib/plan";
import { STATUS, type SpotStatus } from "@/lib/status";
import { boundsOf, FILL, FloorPlan, FloorTabs, Guard, SchematicNote, useView, ViewToggle } from "./floor-plan";
import { useDark, useReduced } from "./preferences";
import { STATUS_ICON, StatusBadge } from "./ui";

const Garage3D = dynamic(() => import("./garage-3d"), { ssr: false, loading: () => null });

export function GarageMap({ spots: all, className = "h-[340px] sm:h-[460px]", details = true }: { spots: MapSpot[]; className?: string; details?: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [chosen, setFloor] = useState<number | null>(null);
  const dark = useDark(), reduced = useReduced();
  // Sempre abre na planta; o 3D só entra quando a pessoa pede, e não fica memorizado aqui.
  const [in3d, setIn3d] = useState(false), can = useView() !== "none", view = !can ? "none" : in3d ? "3d" : "2d";
  const floors = useMemo(() => floorsOf(all), [all]);
  const floor = chosen !== null && floors.includes(chosen) ? chosen : floors.includes(0) ? 0 : floors[0] ?? 0;
  const { spots, placed, sheet, bounds } = useMemo(() => {
    const spots = all.filter((s) => (s.floor ?? 0) === floor), sheet = sheetOf(spots, floor);
    const placed = layoutSpots(spots, sheet === null && all.some((s) => s.plan));
    return { spots, placed, sheet, bounds: boundsOf(placed, sheet) };
  }, [all, floor]);
  const cur = spots.find((s) => s.id === selected);
  if (!spots.length) return null;
  const plan = <FloorPlan placed={placed} bounds={bounds} sheet={sheet} selected={selected} onSelect={setSelected} />;

  return (
    <section aria-label="Mapa da garagem" data-tour="mapa">
      <FloorTabs floors={floors} value={floor} onChange={(f) => { setFloor(f); setSelected(null); }} />
      <div className={`relative ${className}`}>
        {view === "3d" ? <Guard fallback={plan}><Garage3D key={floor} spots={placed} bounds={bounds} selected={selected} onSelect={setSelected} dark={dark} animate={!reduced} sheet={sheet} /></Guard> : plan}
      </div>
      <div className="my-2 flex justify-end"><ViewToggle view={view} onToggle={() => setIn3d(!in3d)} className="" /></div>
      {sheet === null && all.some((s) => s.plan) && <SchematicNote />}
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
