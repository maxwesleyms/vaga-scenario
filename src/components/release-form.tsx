"use client";
import { useState } from "react";
import { createReleaseAction } from "@/actions/app";
import { ActionForm, Check, Field, Select, Submit, TextArea } from "./form";

type Spot = { id: string; label: string; condominium: string; allowCommunity: boolean; from: string; to: string; maxHours: number; timezone: string };
const local = (ms: number, timeZone: string) => {
  const s = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "short" }).format(ms);
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
};
const HOUR = 3_600_000;

export function ReleaseForm({ spots, initial, now }: { spots: Spot[]; initial?: string; now: number }) {
  const [id, setId] = useState(spots.find((s) => s.id === initial)?.id ?? spots[0]!.id);
  const spot = spots.find((s) => s.id === id)!;
  const first = Math.ceil((now + 60_000) / (HOUR / 4)) * (HOUR / 4);
  const [start, setStart] = useState(() => local(first, spot.timezone));
  const [end, setEnd] = useState(() => local(first + 4 * HOUR, spot.timezone));
  const plus = (h: number) => {
    // Soma sobre o relógio local; a conversão de fuso definitiva é feita no servidor.
    const t = new Date(Date.parse(`${start.date}T${start.time}:00Z`) + h * HOUR);
    if (!Number.isNaN(t.getTime())) setEnd({ date: t.toISOString().slice(0, 10), time: t.toISOString().slice(11, 16) });
  };
  return (
    <ActionForm action={createReleaseAction} className="grid gap-5">
      <Select label="Vaga" name="spotId" value={id} onChange={(e) => setId(e.target.value)}>{spots.map((s) => <option key={s.id} value={s.id}>{s.label} ({s.condominium})</option>)}</Select>
      <fieldset className="grid min-w-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3" data-tour="horarios"><legend className="mb-2 font-display text-lg">Início</legend>
        <Field label="Data inicial" name="startDate" type="date" value={start.date} onChange={(e) => setStart({ ...start, date: e.target.value })} required />
        <Field label="Hora inicial" name="startTime" type="time" value={start.time} onChange={(e) => setStart({ ...start, time: e.target.value })} required />
      </fieldset>
      <fieldset className="grid min-w-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3"><legend className="mb-2 font-display text-lg">Término</legend>
        <Field label="Data final" name="endDate" type="date" value={end.date} onChange={(e) => setEnd({ ...end, date: e.target.value })} required />
        <Field label="Hora final" name="endTime" type="time" value={end.time} onChange={(e) => setEnd({ ...end, time: e.target.value })} required />
      </fieldset>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Duração rápida">{[2, 4, 8, 12, 24].filter((h) => h <= spot.maxHours).map((h) => <button key={h} type="button" onClick={() => plus(h)} className="btn btn-quiet btn-sm">{h} horas</button>)}</div>
      <p className="text-sm text-muted">Regras: entrada e saída das {spot.from} às {spot.to}, por até {spot.maxHours} horas.</p>
      {spot.allowCommunity && <Check name="visibility" value="community" label="Mostrar também aos moradores do condomínio" />}
      <TextArea label="Orientações para quem vai usar" name="notes" maxLength={500} hint="Opcional. Aparece na página do convite." />
      <Submit>Liberar vaga</Submit>
    </ActionForm>
  );
}
