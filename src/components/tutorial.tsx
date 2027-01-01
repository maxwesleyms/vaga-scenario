"use client";
import { CircleHelp } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export type Step = { target?: string; title: string; text: string };
const KEY = (p: string) => `vc_tutorial_${p}`;

/** Guia com destaque do componente real. Conta: conclusão no servidor; visitante sem conta: no aparelho. */
export function Tutorial({ profile, steps, done, onFinish, label = "Rever tutorial" }: { label?: string; profile: string; steps: Step[]; done: boolean; onFinish?: (profile: string) => Promise<void> }) {
  const [i, setI] = useState<number | null>(null);
  const [box, setBox] = useState<DOMRect | null>(null);
  const [never, setNever] = useState(true);
  const dialog = useRef<HTMLDialogElement>(null);
  const step = i === null ? null : steps[i];

  useEffect(() => {
    if (done || localStorage.getItem(KEY(profile))) return;
    const t = setTimeout(() => setI(0), 900);
    return () => clearTimeout(t);
  }, [done, profile]);

  const measure = useCallback(() => {
    const el = step?.target ? [...document.querySelectorAll(`[data-tour="${step.target}"]`)].find((e) => e.getClientRects().length) : null;
    setBox(el?.getBoundingClientRect() ?? null);
  }, [step]);
  useEffect(() => {
    if (!step) return;
    const el = step.target ? [...document.querySelectorAll<HTMLElement>(`[data-tour="${step.target}"]`)].find((e) => e.getClientRects().length) : null;
    el?.scrollIntoView({ block: "center" });
    const f = requestAnimationFrame(measure);
    window.addEventListener("resize", measure); window.addEventListener("scroll", measure, true);
    return () => { cancelAnimationFrame(f); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [step, measure]);
  useEffect(() => {
    if (step && !dialog.current?.open) dialog.current?.showModal();
    if (!step) dialog.current?.close();
  }, [step]);

  const finish = () => {
    if (never) { localStorage.setItem(KEY(profile), "1"); void onFinish?.(profile); }
    setI(null);
  };
  const below = box ? box.top + box.height / 2 < innerHeight / 2 : false;

  return (
    <>
      <button type="button" onClick={() => setI(0)} className="btn btn-quiet btn-sm"><CircleHelp size={18} aria-hidden />{label}</button>
      <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); finish(); }} aria-labelledby="tour-title" className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden bg-transparent text-ink backdrop:bg-transparent">
        {step && i !== null && <>
          <div aria-hidden className="pointer-events-none fixed rounded-2xl transition-all duration-300" style={box
            ? { left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12, boxShadow: "0 0 0 3px var(--accent), 0 0 0 200vmax rgb(6 20 23 / .62)" }
            : { left: "50%", top: "50%", width: 0, height: 0, boxShadow: "0 0 0 200vmax rgb(6 20 23 / .62)" }} />
          <div className="card fixed inset-x-4 mx-auto max-w-md" style={!box ? { top: "50%", transform: "translateY(-50%)" } : below ? { bottom: "max(1rem, env(safe-area-inset-bottom))" } : { top: "1rem" }}>
            <p className="text-sm text-muted">{i + 1} de {steps.length}</p>
            <h2 id="tour-title" className="mt-1">{step.title}</h2>
            <p className="mt-2 text-muted">{step.text}</p>
            <label className="mt-3 flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} className="size-5 accent-(--brand)" />Não mostrar novamente</label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" onClick={finish} className="btn btn-sm mr-auto text-muted">Pular tutorial</button>
              {i > 0 && <button type="button" onClick={() => setI(i - 1)} className="btn btn-quiet btn-sm">Voltar</button>}
              <button type="button" autoFocus onClick={() => (i + 1 < steps.length ? setI(i + 1) : finish())} className="btn btn-primary btn-sm">{i + 1 < steps.length ? "Próximo" : "Concluir"}</button>
            </div>
          </div>
        </>}
      </dialog>
    </>
  );
}
