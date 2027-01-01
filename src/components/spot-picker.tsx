"use client";
import { Building2, CarFront, ArrowRight } from "lucide-react";
import dynamic from "next/dynamic";
import { useId, useMemo, useRef, useState } from "react";
import { chooseSpotAction } from "@/actions/app";
import { floorLabel, floorsOf, layoutSpots, sheetOf } from "@/lib/plan";
import type { SpotPlan } from "@/db/schema";
import { boundsOf, FILL, FloorPlan, FloorTabs, Guard, SchematicNote, useView, ViewToggle } from "./floor-plan";
import { ActionForm, Check, Submit } from "./form";
import { useDark, useReduced } from "./preferences";

const Scene = dynamic(() => import("./spot-picker-3d"), { ssr: false, loading: () => null });
type Spot = { id: string; identifier: string; floor: number; plan: SpotPlan | null; location: string; free: boolean };

/** Escolha única da vaga do apartamento: no mapa 3D, na planta 2D ou pelo número. */
export function SpotPicker({ apartmentId, block, number, spots }: { apartmentId: string; block: string; number: string; spots: Spot[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const floors = useMemo(() => floorsOf(spots), [spots]);
  const [floor, setFloor] = useState(floors.includes(0) ? 0 : floors[0] ?? 0);
  const [note, setNote] = useState("");
  const dark = useDark(), reduced = useReduced(), view = useView(), id = useId();
  const confirm = useRef<HTMLDivElement>(null);
  const garage = spots.some((s) => s.plan);
  const { placed, sheet, bounds } = useMemo(() => {
    const list = spots.filter((s) => s.floor === floor).map((s) => ({ ...s, status: s.free ? "available" as const : "inactive" as const })), sheet = sheetOf(list, floor);
    const placed = layoutSpots(list, garage && sheet === null);
    return { placed, sheet, bounds: boundsOf(placed, sheet) };
  }, [spots, floor, garage]);
  const cur = spots.find((s) => s.id === selected), unit = `Apto ${number}`;
  const select = (spotId: string) => {
    const s = spots.find((x) => x.id === spotId);
    if (!s) { setSelected(null); return; }
    setNote(s.free ? "" : `A vaga ${s.identifier} não está livre para escolha. Se ela é sua, fale com a administração.`);
    if (!s.free) return;
    setFloor(s.floor); setSelected(s.id);
  };
  const plan = <FloorPlan placed={placed} bounds={bounds} sheet={sheet} selected={selected} onSelect={select} link={unit} />;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
      <section className="card" aria-label="Mapa para escolher a vaga">
        <FloorTabs floors={floors} value={floor} onChange={(f) => { setFloor(f); setSelected(null); setNote(""); }} />
        <div className={`relative h-[52dvh] min-h-[340px] lg:h-[62dvh] ${view === "2d" ? "pt-14" : ""}`}>
          {view === "3d" ? <Guard fallback={plan}><Scene placed={placed} bounds={bounds} sheet={sheet} garage={garage} floor={floor} selected={selected} onSelect={select} unit={unit} dark={dark} animate={!reduced} /></Guard> : plan}
          <ViewToggle view={view} />
          {cur && view === "3d" && <button type="button" onClick={() => setSelected(null)} className="btn btn-quiet btn-sm absolute bottom-2 left-2">Ver andar inteiro</button>}
          {cur && <button type="button" onClick={() => confirm.current?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" })} className="btn btn-primary btn-sm absolute right-2 bottom-2 lg:hidden">Continuar</button>}
        </div>
        {garage && sheet === null && <SchematicNote />}
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          {([["available", "Livre para escolha"], ["inactive", "Já vinculada ou de uso comum"]] as const).map(([k, l]) => <li key={k} className="inline-flex items-center gap-2"><span aria-hidden className="size-3.5 rounded-sm" style={{ background: FILL[k] }} />{l}</li>)}
        </ul>
      </section>
      <section className="card grid gap-4">
        <div className="grid gap-1.5">
          <label htmlFor={id} className="text-sm font-medium">Ou escolha pelo número</label>
          <select id={id} className="input" value={selected ?? ""} onChange={(e) => select(e.target.value)}>
            <option value="">Selecione a vaga</option>
            {floors.map((f) => <optgroup key={f} label={floorLabel(f)}>{spots.filter((s) => s.floor === f && s.free).map((s) => <option key={s.id} value={s.id}>{s.identifier}</option>)}</optgroup>)}
          </select>
        </div>
        <div ref={confirm} aria-live="polite">
          {note && <p className="mb-3 text-busy">{note}</p>}
          {cur ? <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-soft p-4 text-ink">
            <p className="grid justify-items-start"><Building2 size={22} aria-hidden /><strong className="mt-1 font-display text-xl font-medium">{unit}</strong><span className="text-sm">{block}</span></p>
            <ArrowRight aria-hidden /><span className="sr-only">fica com a</span>
            <p className="grid justify-items-end text-right"><CarFront size={22} aria-hidden /><strong className="mt-1 font-display text-xl font-medium">Vaga {cur.identifier}</strong><span className="text-sm">{floorLabel(cur.floor)}</span></p>
          </div> : <p className="text-muted">Toque na sua vaga no mapa. Ela será ligada ao {unit}, {block}.</p>}
        </div>
        {cur && <ActionForm key={cur.id} action={chooseSpotAction} hidden={{ apartmentId, spotId: cur.id }}>
          <Check name="sure" label={`Confirmo que a vaga ${cur.identifier} é do ${unit}. Depois disso, só a administração pode alterar.`} />
          <Submit className="btn btn-primary w-full">Confirmar minha vaga</Submit>
        </ActionForm>}
        <details className="border-t border-line pt-2">
          <summary className="flex min-h-11 items-center text-brand underline underline-offset-4">Meu apartamento não tem vaga</summary>
          <ActionForm action={chooseSpotAction} hidden={{ apartmentId, spotId: "none" }} className="grid gap-3 pt-2">
            <Check name="sure" label={`Confirmo que o ${unit} não tem vaga. Depois disso, só a administração pode alterar.`} />
            <Submit className="btn btn-quiet">Informar que não tem vaga</Submit>
          </ActionForm>
        </details>
      </section>
    </div>
  );
}
