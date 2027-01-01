"use client";
import { ArrowRight, Building2, CarFront, X } from "lucide-react";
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

/** Escolha única das vagas do apartamento: no mapa 3D, na planta 2D ou pelo número. `count` é definido pela administração. */
export function SpotPicker({ apartmentId, block, number, spots, count, canDecline }: { apartmentId: string; block: string; number: string; spots: Spot[]; count: number; canDecline: boolean }) {
  const [picks, setPicks] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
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
  const chosen = picks.map((p) => spots.find((s) => s.id === p)!), first = chosen[0];
  const anchor = first?.plan ?? placed.find((s) => s.id === first?.id)?.plan ?? null;
  const unit = `Apto ${number}`, done = picks.length === count, names = chosen.map((s) => s.identifier).join(", ").replace(/, ([^,]*)$/, " e $1");

  const show = (s: Spot) => { setFloor(s.floor); setActive(s.id); };
  const select = (spotId: string) => {
    const s = spots.find((x) => x.id === spotId);
    setNote("");
    if (!s) return;
    if (picks.includes(s.id)) { show(s); return; }
    if (!s.free) { setNote(`A vaga ${s.identifier} não está livre para escolha. Se ela é sua, fale com a administração.`); return; }
    if (count > 1 && done) { setNote(`Você já escolheu as ${count} vagas. Para trocar, remova uma delas.`); return; }
    setPicks(count === 1 ? [s.id] : [...picks, s.id]); show(s);
  };
  const remove = (spotId: string) => { setPicks(picks.filter((p) => p !== spotId)); setActive(null); setNote(""); };
  const next = () => (done ? confirm.current?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" }) : setActive(null));
  const plan = <FloorPlan placed={placed} bounds={bounds} sheet={sheet} selected={active} picks={picks} onSelect={select} link={unit} />;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
      <section className="card" aria-label="Mapa para escolher a vaga">
        <FloorTabs floors={floors} value={floor} onChange={(f) => { setFloor(f); setActive(null); setNote(""); }} />
        <div className={`relative h-[52dvh] min-h-[340px] lg:h-[62dvh] ${view === "2d" ? "pt-14" : ""}`}>
          {view === "3d" ? <Guard fallback={plan}><Scene placed={placed} bounds={bounds} sheet={sheet} garage={garage} floor={floor} picks={picks} anchor={anchor} active={active} onSelect={select} unit={unit} dark={dark} animate={!reduced} /></Guard> : plan}
          <ViewToggle view={view} />
          {active && view === "3d" && done && <button type="button" onClick={() => setActive(null)} className="btn btn-quiet btn-sm absolute bottom-2 left-2">Ver andar inteiro</button>}
          {active && <button type="button" onClick={next} className={`btn btn-primary btn-sm absolute right-2 bottom-2 ${done ? "lg:hidden" : ""}`}>{done ? "Continuar" : `Escolher a ${picks.length + 1}ª vaga`}</button>}
        </div>
        {garage && sheet === null && <SchematicNote />}
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          {([["available", "Livre para escolha"], ["inactive", "Já vinculada ou de uso comum"]] as const).map(([k, l]) => <li key={k} className="inline-flex items-center gap-2"><span aria-hidden className="size-3.5 rounded-sm" style={{ background: FILL[k] }} />{l}</li>)}
        </ul>
      </section>
      <section className="card grid gap-4">
        <div className="grid gap-1.5">
          <label htmlFor={id} className="text-sm font-medium">Ou escolha pelo número</label>
          <select id={id} className="input" value={count === 1 ? picks[0] ?? "" : ""} onChange={(e) => select(e.target.value)}>
            <option value="">Selecione a vaga</option>
            {floors.map((f) => <optgroup key={f} label={floorLabel(f)}>{spots.filter((s) => s.floor === f && s.free && (count === 1 || !picks.includes(s.id))).map((s) => <option key={s.id} value={s.id}>{s.identifier}</option>)}</optgroup>)}
          </select>
        </div>
        <div ref={confirm} aria-live="polite">
          {note && <p className="mb-3 text-busy">{note}</p>}
          {count > 1 && <p className="mb-2 font-medium">{picks.length} de {count} vagas escolhidas</p>}
          {chosen.length ? <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-soft p-4 text-ink">
            <p className="grid justify-items-start"><Building2 size={22} aria-hidden /><strong className="mt-1 font-display text-xl font-medium">{unit}</strong><span className="text-sm">{block}</span></p>
            <ArrowRight aria-hidden className="shrink-0" /><span className="sr-only">fica com</span>
            <ul className="grid gap-2">{chosen.map((s) => (
              <li key={s.id} className="flex items-center justify-end gap-2 text-right">
                <p className="grid justify-items-end">{count === 1 && <CarFront size={22} aria-hidden />}<strong className="font-display text-xl font-medium">Vaga {s.identifier}</strong><span className="text-sm">{floorLabel(s.floor)}</span></p>
                {count > 1 && <button type="button" onClick={() => remove(s.id)} aria-label={`Remover a vaga ${s.identifier}`} className="grid size-11 place-items-center rounded-lg border border-line bg-surface"><X size={18} aria-hidden /></button>}
              </li>))}</ul>
          </div> : <p className="text-muted">{count > 1 ? `Toque nas suas ${count} vagas no mapa. Elas serão ligadas ao ${unit}, ${block}.` : `Toque na sua vaga no mapa. Ela será ligada ao ${unit}, ${block}.`}</p>}
        </div>
        {done && <ActionForm key={picks.join()} action={chooseSpotAction} hidden={{ apartmentId, spotIds: picks.join() }}>
          <Check name="sure" label={`Confirmo que ${count > 1 ? `as vagas ${names} são` : `a vaga ${names} é`} do ${unit}. Depois disso, só a administração pode alterar.`} />
          <Submit className="btn btn-primary w-full">{count > 1 ? "Confirmar minhas vagas" : "Confirmar minha vaga"}</Submit>
        </ActionForm>}
        {canDecline && <details className="border-t border-line pt-2">
          <summary className="flex min-h-11 items-center text-brand underline underline-offset-4">Meu apartamento não tem vaga</summary>
          <ActionForm action={chooseSpotAction} hidden={{ apartmentId, spotIds: "none" }} className="grid gap-3 pt-2">
            <Check name="sure" label={`Confirmo que o ${unit} não tem vaga. Depois disso, só a administração pode alterar.`} />
            <Submit className="btn btn-quiet">Informar que não tem vaga</Submit>
          </ActionForm>
        </details>}
      </section>
    </div>
  );
}
