"use client";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from "react";
import type { ActionState } from "@/server/action";
import { BrandLogo } from "./brand";
import { type Action, FormContext, Submit } from "./form";
import { Preferences } from "./preferences";

/** Moldura comum a todos os passo a passo: progresso no topo, uma pergunta por tela, botões fixos no rodapé. */
export function WizardFrame({ at, total, title, titleRef, exit, children, status, back, primary, narrow }: {
  at: number; total: number; title: string; titleRef: Ref<HTMLHeadingElement>; exit?: ReactNode; children: ReactNode; status?: ReactNode; back?: () => void; primary: ReactNode; narrow?: boolean;
}) {
  return (
    <div className={`mx-auto flex min-h-dvh flex-col px-4 sm:px-6 ${narrow ? "max-w-xl" : "max-w-3xl"}`}>
      <header className="flex items-center justify-between gap-3 py-3"><BrandLogo size={28} /><div className="flex items-center gap-1"><span className="hidden sm:block"><Preferences /></span>{exit}</div></header>
      <div role="progressbar" aria-label="Progresso" aria-valuemin={1} aria-valuemax={total} aria-valuenow={at + 1} aria-valuetext={`Passo ${at + 1} de ${total}`} className="flex gap-1.5">
        {Array.from({ length: total }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= at ? "bg-brand" : "bg-line"}`} />)}
      </div>
      <main id="conteudo" className="flex flex-1 flex-col overflow-x-clip pt-5 pb-4">
        <h1 key={at} ref={titleRef} tabIndex={-1} className="step-in outline-none">{title}</h1>
        {children}
      </main>
      <footer className="sticky bottom-0 -mx-4 border-t border-line bg-paper px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6">
        {status}
        <div className="flex items-start gap-3">{back && <button type="button" onClick={back} className="btn btn-quiet"><ArrowLeft size={18} aria-hidden />Voltar</button>}{primary}</div>
      </footer>
    </div>
  );
}

export type FormStep = {
  title: string; lead?: ReactNode; body: ReactNode; /** Texto do botão que avança. */ next?: string;
  /** Regras além das nativas do campo. Só agilizam: o servidor valida tudo de novo. */ check?: (d: FormData) => Record<string, string> | undefined;
};
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const problem = (el: Control) => {
  if (el.required && (el instanceof HTMLInputElement && el.type === "checkbox" ? !el.checked : !el.value.trim())) return el.type === "checkbox" ? "É preciso aceitar para continuar" : "Preencha para continuar";
  if (el instanceof HTMLInputElement && el.value && el.minLength > 0 && el.value.length < el.minLength) return `Use pelo menos ${el.minLength} caracteres`;
  if (el.validity.typeMismatch) return "E-mail inválido";
  if (el.validity.patternMismatch) return el.name === "code" ? "Digite os 6 números" : "Valor inválido";
  return null;
};

/** Um único formulário dividido em telas: o que foi digitado nunca se perde, e só a última tela envia. */
export function FormWizard({ action, steps, submit, hidden, exit }: { action: Action; steps: FormStep[]; submit: string; hidden?: Record<string, string>; exit?: ReactNode }) {
  const [at, setAt] = useState(0);
  const [errors, setErrors] = useState<Pick<ActionState, "error" | "fields">>({});
  const form = useRef<HTMLFormElement>(null), title = useRef<HTMLHeadingElement>(null), moved = useRef(false);
  const last = at === steps.length - 1, step = steps[at]!;
  const section = (i: number) => form.current?.querySelector<HTMLElement>(`[data-step="${i}"]`);

  const [state, dispatch, pending] = useActionState(async (prev: ActionState, data: FormData) => {
    const r = await action(prev, data);
    if (r?.error) {
      // O erro volta para a tela do campo correspondente.
      const names = Object.keys(r.fields ?? {}), i = steps.findIndex((_, i) => names.some((n) => section(i)?.querySelector(`[name="${n}"]`)));
      startTransition(() => { setErrors(r); if (i >= 0) setAt(i); });
    }
    return r;
  }, {});

  useEffect(() => {
    const bad = form.current?.querySelector<HTMLElement>(`[data-step="${at}"] [aria-invalid="true"]`);
    if (bad) bad.focus();
    else if (moved.current) { title.current?.focus(); window.scrollTo(0, 0); }
    moved.current = false;
  }, [at, errors]);

  const go = (to: number) => { moved.current = true; setErrors({}); setAt(to); };
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget), fields: Record<string, string> = {};
    for (const el of section(at)?.querySelectorAll<Control>("input[name], select[name], textarea[name]") ?? []) { const p = problem(el); if (p) fields[el.name] ??= p; }
    Object.assign(fields, { ...step.check?.(data), ...fields });
    if (Object.keys(fields).length) { setErrors({ fields }); return; }
    if (!last) { go(at + 1); return; }
    setErrors({});
    startTransition(() => dispatch(data));
  };
  return (
    <FormContext value={{ state: { ...state, fields: errors.fields }, pending }}>
      <form ref={form} onSubmit={onSubmit} noValidate>
        {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <WizardFrame narrow at={at} total={steps.length} title={step.title} titleRef={title} exit={exit} back={at > 0 ? () => go(at - 1) : undefined}
          status={errors.error && <p role="alert" className="pb-3 text-busy">{errors.error}</p>}
          primary={<Submit className="btn btn-primary flex-1">{last ? submit : <>{step.next ?? "Próximo"}<ArrowRight size={18} aria-hidden /></>}</Submit>}>
          {steps.map((s, i) => <section key={i} data-step={i} hidden={i !== at} className="step-in">{s.lead && <p className="mt-2 text-muted">{s.lead}</p>}<div className="mt-6 grid gap-5">{s.body}</div></section>)}
        </WizardFrame>
      </form>
    </FormContext>
  );
}
