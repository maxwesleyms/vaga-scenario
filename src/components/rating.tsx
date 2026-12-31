"use client";
import { Star } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { postponeRatingAction, rateAction } from "@/actions/app";
import { ActionForm, Submit, TextArea } from "./form";

type Props = { id: string; rater: "guest" | "owner"; token?: string; spot: string; auto: boolean };

/** "auto" abre sozinho uma vez; depois de "Avaliar depois", só pelo botão. */
export function RatingPrompt({ id, rater, token, spot, auto }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [score, setScore] = useState(0);
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => { if (!document.querySelector("dialog[open]")) ref.current?.showModal(); }, 600);
    return () => clearTimeout(t);
  }, [auto]);
  const hidden = { id, rater, token };
  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => ref.current?.showModal()}><Star size={18} aria-hidden />Avaliar utilização</button>
      <dialog ref={ref} aria-labelledby={`rate-${id}`} className="card m-auto w-[calc(100%-2rem)] max-w-md text-ink">
        <h2 id={`rate-${id}`}>Como foi sua experiência?</h2>
        <p className="mt-1 text-muted">Vaga {spot}</p>
        <ActionForm action={rateAction} hidden={hidden} className="mt-4 grid gap-4">
          <fieldset>
            <legend className="sr-only">Nota de 1 a 5 estrelas</legend>
            <div className="flex justify-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="grid size-13 place-items-center rounded-xl has-focus-visible:outline-3 has-focus-visible:outline-accent">
                  <input type="radio" name="score" value={n} className="sr-only" checked={score === n} onChange={() => setScore(n)} aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`} />
                  <motion.span animate={{ scale: n <= score ? 1.12 : 1 }} transition={{ type: "spring", stiffness: 400, damping: 14 }}>
                    <Star size={36} strokeWidth={1.4} className={n <= score ? "fill-upcoming text-upcoming" : "text-muted"} />
                  </motion.span>
                </label>
              ))}
            </div>
          </fieldset>
          <TextArea label="Conte o que achou ou sugira melhorias." name="comment" maxLength={500} hint="Opcional. Não inclua dados pessoais." />
          <Submit>Enviar avaliação</Submit>
        </ActionForm>
        <div className="mt-2 flex flex-wrap justify-between gap-2">
          {([["later", "Avaliar depois"], ["dismissed", "Não quero avaliar"]] as const).map(([state, label]) => (
            <ActionForm key={state} action={async (s, f) => { const r = await postponeRatingAction(s, f); if (r.ok) ref.current?.close(); return r; }} hidden={{ ...hidden, state }} className="" quiet>
              <Submit className="btn btn-sm text-muted">{label}</Submit>
            </ActionForm>
          ))}
        </div>
      </dialog>
    </>
  );
}
