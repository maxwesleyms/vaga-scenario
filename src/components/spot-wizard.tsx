"use client";
import { ArrowLeft, ArrowRight, Building2, CarFront, Check, Layers, Maximize2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { chooseSpotAction, postponeChoiceAction } from "@/actions/app";
import type { SpotPlan } from "@/db/schema";
import { floorLabel, floorsOf, layoutSpots, sheetOf } from "@/lib/plan";
import { boundsOf, FloorPlan, Guard, SchematicNote, useView, ViewToggle } from "./floor-plan";
import { ActionForm, Submit } from "./form";
import { Logo } from "./logo";
import { useDark, useReduced } from "./preferences";

const Scene = dynamic(() => import("./spot-picker-3d"), { ssr: false, loading: () => null });
type Spot = { id: string; identifier: string; floor: number; plan: SpotPlan | null; location: string; free: boolean };
type Step = { kind: "inicio" } | { kind: "piso" | "vaga"; slot: number } | { kind: "confirmar" };

/**
 * Primeiro uso, um passo por tela: início, piso, vaga (repetidos se o apartamento tiver mais de uma)
 * e confirmação. Nada é gravado antes da confirmação. `count` é definido pela administração.
 */
export function SpotWizard({ unit, name, count, first, spots }: {
  unit: { id: string; block: string; number: string; condominium: string }; name: string; count: number; /** O apartamento ainda não tem nenhuma vaga. */ first: boolean; spots: Spot[];
}) {
  const router = useRouter();
  const dark = useDark(), reduced = useReduced(), view = useView(), selectId = useId();
  const floors = useMemo(() => floorsOf(spots), [spots]);
  const steps = useMemo<Step[]>(() => [
    { kind: "inicio" },
    ...Array.from({ length: count }, (_, slot): Step[] => [...(floors.length > 1 ? [{ kind: "piso" as const, slot }] : []), { kind: "vaga", slot }]).flat(),
    { kind: "confirmar" },
  ], [count, floors]);
  const [at, setAt] = useState(0);
  const [none, setNone] = useState(false);
  const [picked, setPicked] = useState<(string | undefined)[]>([]);
  const [chosenFloor, setChosenFloor] = useState<(number | undefined)[]>([]);
  const [wide, setWide] = useState(false);
  const [note, setNote] = useState("");
  const title = useRef<HTMLHeadingElement>(null), moved = useRef(false);

  const step = steps[at]!, slot = "slot" in step ? step.slot : 0, apt = `Apto ${unit.number}`, nth = count > 1 ? `${slot + 1}ª vaga` : "vaga";
  // Uma vaga que deixou de estar livre (depois de atualizar a página) sai da seleção.
  const find = (id?: string) => spots.find((s) => s.id === id && s.free);
  const chosen = Array.from({ length: count }, (_, i) => find(picked[i])), cur = chosen[slot];
  const all = chosen.filter((s): s is Spot => Boolean(s)), picks = all.map((s) => s.id);
  const floorChoice = floors.length === 1 ? floors[0] : chosenFloor[slot], floor = floorChoice ?? floors[0] ?? 0;
  const garage = spots.some((s) => s.plan);
  const { placed, sheet, bounds } = useMemo(() => {
    const list = spots.filter((s) => s.floor === floor).map((s) => ({ ...s, status: s.free ? "available" as const : "inactive" as const })), sheet = sheetOf(list, floor);
    const placed = layoutSpots(list, garage && sheet === null);
    return { placed, sheet, bounds: boundsOf(placed, sheet) };
  }, [spots, floor, garage]);
  const anchor = all[0]?.plan ?? placed.find((s) => s.id === all[0]?.id)?.plan ?? null;

  useEffect(() => { if (moved.current) { title.current?.focus(); window.scrollTo(0, 0); } }, [at]);
  const go = (to: number) => { moved.current = true; setNote(""); setWide(false); setAt(to); };
  const back = () => { if (step.kind === "confirmar") router.refresh(); if (none) { setNone(false); go(0); } else go(at - 1); };
  const next = () => {
    if (step.kind === "piso" && floorChoice === undefined) setNote("Escolha o piso para continuar.");
    else if (step.kind === "vaga" && !cur) setNote("Toque na sua vaga, ou escolha pelo número, para continuar.");
    else go(at + 1);
  };
  const put = <T,>(list: (T | undefined)[], value: T | undefined) => { const copy = [...list]; copy[slot] = value; return copy; };
  const pickFloor = (f: number) => { setNote(""); setChosenFloor(put(chosenFloor, f)); if (cur && cur.floor !== f) setPicked(put(picked, undefined)); };
  const pick = (id: string) => {
    const s = spots.find((x) => x.id === id);
    setNote("");
    if (!s) return;
    if (!s.free) { setNote(`A vaga ${s.identifier} não está livre. Se ela é sua, toque em "Depois" e fale com a administração.`); return; }
    if (picks.includes(s.id) && cur?.id !== s.id) { setNote(`Você já escolheu a vaga ${s.identifier}. Toque na outra.`); return; }
    setPicked(put(picked, s.id)); setChosenFloor(put(chosenFloor, s.floor)); setWide(false);
  };

  const heading = {
    inicio: first ? `Olá, ${name}! Vamos achar ${count > 1 ? `suas ${count} vagas` : "sua vaga"}` : `Olá, ${name}! ${count > 1 ? `Faltam ${count} vagas` : "Falta uma vaga"}`,
    piso: `Em qual piso fica a sua ${nth}?`,
    vaga: `Toque na sua ${nth}`,
    confirmar: none ? "Seu apartamento não tem vaga?" : "Está tudo certo?",
  }[step.kind];
  const plan = <FloorPlan placed={placed} bounds={bounds} sheet={sheet} selected={cur?.id ?? null} picks={picks} onSelect={pick} link={apt} />;

  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4 sm:px-6">
      <header className="flex items-center justify-between gap-3 py-3">
        <Logo size={28} />
        <form action={postponeChoiceAction}><button className="btn btn-sm text-muted">Depois</button></form>
      </header>
      <div role="progressbar" aria-label="Progresso" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={at + 1} aria-valuetext={`Passo ${at + 1} de ${steps.length}`} className="flex gap-1.5">
        {steps.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= at ? "bg-brand" : "bg-line"}`} />)}
      </div>

      <main id="conteudo" className="flex flex-1 flex-col overflow-x-clip pt-5 pb-4">
        <div key={at} className="step-in flex flex-1 flex-col">
          <h1 ref={title} tabIndex={-1} className="outline-none">{heading}</h1>

          {step.kind === "inicio" && <div className="flex flex-1 flex-col justify-center gap-8 py-8">
            <div className="card flex items-center gap-4"><Building2 size={36} strokeWidth={1.5} className="shrink-0 text-brand" aria-hidden /><p><strong className="font-display text-2xl font-medium">{apt}</strong><br /><span className="text-muted">{unit.block}, {unit.condominium}</span></p></div>
            <p className="max-w-[46ch] text-lg text-muted">É rápido: diga o piso e toque na vaga no mapa. Você faz isso uma única vez.</p>
            {first && <button type="button" onClick={() => { setNone(true); go(steps.length - 1); }} className="link min-h-11 self-start">Meu apartamento não tem vaga</button>}
          </div>}

          {step.kind === "piso" && <div role="group" aria-label="Piso" className="grid flex-1 content-center gap-4 py-8">
            {floors.map((f) => {
              const free = spots.filter((s) => s.floor === f && s.free), on = floorChoice === f;
              return (
                <button key={f} type="button" aria-pressed={on} onClick={() => pickFloor(f)} className={`card flex min-h-24 items-center gap-4 text-left transition ${on ? "border-brand bg-brand-soft ring-2 ring-brand ring-inset" : "hover:border-brand"}`}>
                  <Layers size={32} strokeWidth={1.5} className="shrink-0 text-brand" aria-hidden />
                  <span className="flex-1"><strong className="font-display text-2xl font-medium">{floorLabel(f)}</strong><br /><span className={on ? "text-ink" : "text-muted"}>{free.length ? `Vagas entre ${free[0]!.identifier} e ${free.at(-1)!.identifier}`.replaceAll("-", "\u2011") : "Nenhuma vaga livre"}</span></span>
                  {on && <Check size={26} className="text-brand" aria-hidden />}
                </button>
              );
            })}
          </div>}

          {step.kind === "vaga" && <>
            <p className="mt-1 text-muted">{floorLabel(floor)}. As verdes estão livres para escolha.</p>
            <div className={`relative mt-3 min-h-[280px] flex-1 overflow-hidden rounded-2xl border border-line bg-surface ${view === "3d" ? "" : "pt-14"}`}>
              <div className={view === "3d" ? "absolute inset-0" : "absolute inset-x-2 top-14 bottom-2"}>
                {view === "3d" ? <Guard fallback={plan}><Scene placed={placed} bounds={bounds} sheet={sheet} garage={garage} floor={floor} picks={picks} anchor={anchor} active={wide ? null : cur?.id ?? null} onSelect={pick} unit={apt} dark={dark} animate={!reduced} /></Guard> : plan}
              </div>
              <ViewToggle view={view} />
              {cur && !wide && view === "3d" && <button type="button" onClick={() => setWide(true)} className="btn btn-quiet btn-sm absolute bottom-2 left-2"><Maximize2 size={16} aria-hidden />Ver piso inteiro</button>}
            </div>
            {garage && sheet === null && <SchematicNote />}
            <div className="mt-3 flex items-center gap-3">
              <label htmlFor={selectId} className="text-sm font-medium">Ou pelo número</label>
              <select id={selectId} className="input flex-1" value={cur?.id ?? ""} onChange={(e) => pick(e.target.value)}>
                <option value="">Selecione</option>
                {floors.map((f) => <optgroup key={f} label={floorLabel(f)}>{spots.filter((s) => s.floor === f && s.free && (s.id === cur?.id || !picks.includes(s.id))).map((s) => <option key={s.id} value={s.id}>{s.identifier}</option>)}</optgroup>)}
              </select>
            </div>
          </>}

          {step.kind === "confirmar" && <div className="flex flex-1 flex-col justify-center gap-6 py-8">
            <div className="card flex items-center justify-between gap-4">
              <p><Building2 size={32} strokeWidth={1.5} className="text-brand" aria-hidden /><strong className="mt-2 block font-display text-2xl font-medium">{apt}</strong><span className="text-muted">{unit.block}</span></p>
              <ArrowRight aria-hidden className="shrink-0 text-muted" /><span className="sr-only">fica com</span>
              {none ? <p className="font-display text-2xl">Sem vaga</p> : <ul className="grid gap-4 text-right">{all.map((s) => <li key={s.id}>{count === 1 && <CarFront size={32} strokeWidth={1.5} className="ml-auto text-brand" aria-hidden />}<strong className="mt-2 block font-display text-2xl font-medium">Vaga {s.identifier}</strong><span className="text-muted">{floorLabel(s.floor)}</span></li>)}</ul>}
            </div>
            <p className="max-w-[46ch] text-lg text-muted">Ao confirmar, só a administração poderá alterar. {none ? "Se você tem vaga, volte e escolha no mapa." : "Se algo estiver errado, volte e corrija agora."}</p>
          </div>}
        </div>
      </main>

      <footer className="sticky bottom-0 -mx-4 border-t border-line bg-paper px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6">
        <p aria-live="polite" className={note ? "pb-3 text-busy" : step.kind === "vaga" && cur ? "pb-3" : "sr-only"}>
          {note || (step.kind === "vaga" && cur ? <><strong className="font-medium">Vaga {cur.identifier}</strong>, {floorLabel(cur.floor)}, para o {apt}</> : "")}
        </p>
        <div className="flex items-start gap-3">
          {at > 0 && <button type="button" onClick={back} className="btn btn-quiet"><ArrowLeft size={18} aria-hidden />Voltar</button>}
          {step.kind === "confirmar"
            ? <ActionForm key={none ? "none" : picks.join()} action={chooseSpotAction} hidden={{ apartmentId: unit.id, spotIds: none ? "none" : picks.join(), sure: "on" }} className="grid flex-1 gap-2"><Submit className="btn btn-primary w-full">Confirmar</Submit></ActionForm>
            : <button type="button" onClick={next} className="btn btn-primary flex-1">{step.kind === "inicio" ? "Começar" : "Próximo"}<ArrowRight size={18} aria-hidden /></button>}
        </div>
      </footer>
    </div>
  );
}
