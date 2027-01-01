"use client";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import type { ActionState } from "@/server/action";

export const FormContext = createContext<{ state: ActionState; pending: boolean }>({ state: {}, pending: false });
export type Action = (s: ActionState, f: FormData) => Promise<ActionState>;

/** Formulário ligado a uma Server Action, com erros por campo. Preserva o que foi digitado quando há erro. */
export function ActionForm({ action, children, className = "grid gap-4", confirm, reset, quiet, hidden }: {
  action: Action; children: ReactNode; className?: string; confirm?: string; reset?: boolean; quiet?: boolean; hidden?: Record<string, string | null | undefined>;
}) {
  const [state, dispatch, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && reset) form.current?.reset();
    if (state.fields) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state, reset]);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending || (confirm && !window.confirm(confirm))) return;
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => dispatch(data));
  };
  return (
    <FormContext value={{ state, pending }}>
      <form ref={form} action={dispatch} onSubmit={submit} className={className} noValidate>
        {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v ?? ""} />)}
        {children}
        {state.error && <p role="alert" className="basis-full text-sm text-busy">{state.error}</p>}
        {state.ok && state.message && !quiet && <p role="status" className="basis-full text-sm break-words text-available">{state.message}</p>}
      </form>
    </FormContext>
  );
}

export function Submit({ children, className = "btn btn-primary", ...p }: ComponentProps<"button">) {
  const { pending } = useContext(FormContext);
  return (
    <button type="submit" {...p} className={className} aria-disabled={pending} aria-busy={pending}>
      {pending && <LoaderCircle size={18} className="animate-spin" aria-hidden />}{children}
    </button>
  );
}

function useField(name: string, hint?: string) {
  const { state } = useContext(FormContext);
  const id = useId();
  const error = state.fields?.[name];
  return { id, error, aria: { "aria-invalid": Boolean(error), "aria-describedby": error ? `${id}-e` : hint ? `${id}-h` : undefined } };
}
function Wrap({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children}
      {error ? <p id={`${id}-e`} className="text-sm text-busy">{error}</p> : hint && <p id={`${id}-h`} className="text-sm text-muted">{hint}</p>}
    </div>
  );
}
type Base = { label: string; name: string; hint?: string };

export function Field({ label, name, hint, ...p }: Base & ComponentProps<"input">) {
  const f = useField(name, hint);
  return <Wrap {...f} label={label} hint={hint}><input id={f.id} name={name} className="input" {...f.aria} {...p} /></Wrap>;
}
export function PasswordField({ label, name, hint, ...p }: Base & ComponentProps<"input">) {
  const f = useField(name, hint);
  const [show, setShow] = useState(false);
  return (
    <Wrap {...f} label={label} hint={hint}>
      <span className="relative block">
        <input id={f.id} name={name} type={show ? "text" : "password"} className="input pr-13" autoCapitalize="none" spellCheck={false} {...f.aria} {...p} />
        <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label="Mostrar senha" className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-muted">
          {show ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </span>
    </Wrap>
  );
}
export function CodeField({ autoFocus = true }: { autoFocus?: boolean }) {
  return <Field label="Código de 6 números" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" required autoFocus={autoFocus}
    className="input text-center font-display text-3xl tracking-[.4em]" hint="Vale por 10 minutos. Confira também a caixa de spam." />;
}
export function Select({ label, name, hint, children, ...p }: Base & ComponentProps<"select">) {
  const f = useField(name, hint);
  return <Wrap {...f} label={label} hint={hint}><select id={f.id} name={name} className="input" {...f.aria} {...p}>{children}</select></Wrap>;
}
export function TextArea({ label, name, hint, ...p }: Base & ComponentProps<"textarea">) {
  const f = useField(name, hint);
  return <Wrap {...f} label={label} hint={hint}><textarea id={f.id} name={name} rows={3} className="input py-3" {...f.aria} {...p} /></Wrap>;
}
export function Check({ label, name, children, ...p }: { label?: string; name: string; children?: ReactNode } & ComponentProps<"input">) {
  const f = useField(name);
  return (
    <div>
      <label className="flex min-h-11 items-center gap-3 text-[.95rem]">
        <input type="checkbox" name={name} className="size-5 shrink-0 accent-(--brand)" {...f.aria} {...p} /><span>{label}{children}</span>
      </label>
      {f.error && <p id={`${f.id}-e`} className="text-sm text-busy">{f.error}</p>}
    </div>
  );
}
