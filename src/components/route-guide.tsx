"use client";
import { MessageCircle, Pause, Play, RotateCcw } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import type { SpotPlan } from "@/db/schema";
import type { Route } from "@/lib/route";
import { whatsappUrl } from "@/lib/whatsapp";
import { Guard, useView } from "./floor-plan";
import { useDark, useReduced } from "./preferences";
import { CopyButton } from "./share";
import { SpotLocation } from "./spot-location";

const Scene = dynamic(() => import("./route-scene"), { ssr: false, loading: () => null });

/**
 * Como chegar: animação do carro entrando e indo até a vaga, com o mesmo caminho em texto.
 * Sem 3D, com movimento reduzido ou preferência por planta, abre no desenho parado.
 */
export function RouteGuide({ route, plan, identifier, floor, share }: { route: Route; plan: SpotPlan; identifier: string; floor: number; share?: { url: string; message: string } }) {
  const view = useView(), reduced = useReduced(), dark = useDark();
  const [asked, setAsked] = useState(false), [paused, setPaused] = useState(false), [done, setDone] = useState(false), [step, setStep] = useState(0), [run, setRun] = useState(0);
  const show = view !== "none" && (asked || (view === "3d" && !reduced));
  const again = () => { setAsked(true); setPaused(false); setDone(false); setStep(0); setRun((n) => n + 1); };
  const still = <SpotLocation plan={plan} identifier={identifier} floor={floor} route={route.points} />;
  return (
    <section aria-label="Como chegar" className="mt-5">
      <h2>Como chegar à vaga {identifier}</h2>
      {show ? (
        <Guard fallback={still}>
          <div className="relative mt-3 h-[22rem] overflow-hidden rounded-xl bg-sunken sm:h-[26rem]">
            <Scene key={run} route={route} identifier={identifier} dark={dark} playing={!paused && !done} onStep={setStep} onDone={() => setDone(true)} />
            <p aria-hidden className="absolute inset-x-2 bottom-2 rounded-lg bg-surface/95 px-3 py-2 text-[.95rem] font-medium">{done ? `Você chegou à vaga ${identifier}.` : route.steps[step]!.text}</p>
            <div className="absolute top-2 right-2">{done ? <button type="button" className="btn btn-quiet btn-sm" onClick={again}><RotateCcw size={18} aria-hidden />Ver de novo</button>
              : <button type="button" className="btn btn-quiet btn-sm" onClick={() => setPaused(!paused)}>{paused ? <><Play size={18} aria-hidden />Continuar</> : <><Pause size={18} aria-hidden />Pausar</>}</button>}</div>
          </div>
        </Guard>
      ) : <>{still}{view !== "none" && <button type="button" className="btn btn-quiet mt-3" onClick={again}><Play size={18} aria-hidden />Ver a animação do caminho</button>}</>}
      <ol className="mt-4 grid gap-2">{route.steps.map((s, i) => (
        <li key={i} className="flex gap-3"><span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-medium ${show && i === step ? "bg-brand text-brand-ink" : "bg-sunken"}`}>{i + 1}</span><span>{s.text}</span></li>))}</ol>
      <p className="mt-3 text-sm text-muted">Trajeto ilustrativo, traçado sobre as plantas do condomínio. No local, siga a sinalização e as orientações da portaria.</p>
      {share && <div className="mt-4 flex flex-wrap gap-3"><a className="btn btn-primary" href={whatsappUrl(share.message)} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden />Enviar caminho pelo WhatsApp</a><CopyButton text={share.url} label="Copiar link do caminho" /></div>}
    </section>
  );
}
