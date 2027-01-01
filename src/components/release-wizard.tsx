"use client";
import { Check as Tick, CircleParking } from "lucide-react";
import Link from "next/link";
import { useContext, useState } from "react";
import { createReleaseAction, updateReleaseAction } from "@/actions/app";
import { Check, Field, FormContext, TextArea } from "./form";
import { Rows } from "./ui";
import { type FormStep, FormWizard } from "./wizard";

type Spot = { id: string; label: string; place: string; allowCommunity: boolean; from: string; to: string; maxHours: number; timezone: string };
type Errors = Record<string, string> | undefined;
type Wall = { date: string; time: string };
const HOUR = 3_600_000;
const local = (ms: number, timeZone: string): Wall => {
  const s = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "short" }).format(ms);
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
};
// Contas sobre o relógio local, só para orientar; a conversão de fuso definitiva é feita no servidor.
const ms = (w: Wall) => Date.parse(`${w.date}T${w.time}:00Z`);
const wall = (t: number): Wall => ({ date: new Date(t).toISOString().slice(0, 10), time: new Date(t).toISOString().slice(11, 16) });
const say = (w: Wall) => (Number.isNaN(ms(w)) ? "" : new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(ms(w)));
const length = (h: number) => {
  const m = Math.round(h * 60), d = Math.floor(m / 1440), r = Math.floor((m % 1440) / 60), min = m % 60;
  return [d && `${d} ${d > 1 ? "dias" : "dia"}`, r && `${r} ${r > 1 ? "horas" : "hora"}`, min && `${min} min`].filter(Boolean).join(" e ");
};

export type Editing = { id: string; start: number; end: number; notes: string; community: boolean; /** Já há reserva: o período não muda. */ booked: boolean };

/** Liberar (ou alterar) uma vaga, uma pergunta por tela. Quem chega por "Liberar esta vaga" já começa no horário. */
export function ReleaseWizard({ spots, initial, now, edit }: { spots: Spot[]; initial?: string; now: number; edit?: Editing }) {
  const preset = spots.length === 1 ? spots[0]!.id : spots.find((s) => s.id === initial)?.id;
  const [id, setId] = useState(preset ?? "");
  const spot = spots.find((s) => s.id === id) ?? spots[0]!;
  const first = Math.ceil((now + 60_000) / (HOUR / 4)) * (HOUR / 4);
  const [start, setStart] = useState(() => local(edit?.start ?? first, spot.timezone));
  const [end, setEnd] = useState(() => local(edit?.end ?? first + 4 * HOUR, spot.timezone));
  const [notes, setNotes] = useState(edit?.notes ?? ""), [community, setCommunity] = useState(edit?.community ?? false);
  const hours = (ms(end) - ms(start)) / HOUR;
  // Mudar o início preserva a duração escolhida.
  const moveStart = (w: Wall) => { if (hours > 0 && !Number.isNaN(ms(w))) setEnd(wall(ms(w) + hours * HOUR)); setStart(w); };
  const outside = (t: string) => t < spot.from || t > spot.to;
  const sameStart = edit && ms(start) === ms(local(edit.start, spot.timezone));
  const open = `Este condomínio permite entrada e saída das ${spot.from} às ${spot.to}.`;

  const steps: FormStep[] = [
    ...(preset ? [] : [{
      title: "Qual vaga você quer liberar?", check: (): Errors => (id ? undefined : { spotId: "Escolha uma vaga" }),
      body: <SpotCards spots={spots} id={id} onPick={setId} />,
    }]),
    ...(edit?.booked ? [] : [{
      title: `A partir de quando a vaga ${spot.label} fica livre?`, lead: open,
      check: (): Errors => (sameStart ? undefined : ms(start) < ms(local(Date.now() - 5 * 60_000, spot.timezone)) ? { startTime: "Horário já passou" } : outside(start.time) ? { startTime: "Fora do horário permitido" } : undefined),
      body: <>
        <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
          <Field label="Data inicial" name="startDate" type="date" value={start.date} onChange={(e) => moveStart({ ...start, date: e.target.value })} required />
          <Field label="Hora inicial" name="startTime" type="time" value={start.time} onChange={(e) => moveStart({ ...start, time: e.target.value })} required />
        </div>
        <p className="text-lg" aria-live="polite">{say(start)}</p>
      </>,
    },
    {
      title: "Por quanto tempo?", lead: `Até ${length(spot.maxHours)}. Toque em uma duração ou informe o término.`,
      check: (): Errors => (hours <= 0 ? { endTime: "Deve ser depois do início" } : hours > spot.maxHours ? { endDate: "Período acima do limite" } : outside(end.time) ? { endTime: "Fora do horário permitido" } : undefined),
      body: <>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Duração">{[1, 2, 4, 8, 12, 24].filter((h) => h <= spot.maxHours).map((h) => <button key={h} type="button" aria-pressed={hours === h} onClick={() => setEnd(wall(ms(start) + h * HOUR))} className={`btn ${hours === h ? "btn-primary" : "btn-quiet"}`}>{h === 1 ? "1 hora" : `${h} horas`}</button>)}</div>
        <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
          <Field label="Data final" name="endDate" type="date" value={end.date} onChange={(e) => setEnd({ ...end, date: e.target.value })} required />
          <Field label="Hora final" name="endTime" type="time" value={end.time} onChange={(e) => setEnd({ ...end, time: e.target.value })} required />
        </div>
        <p className="text-lg" aria-live="polite">{hours > 0 && `Termina ${say(end)}`}</p>
      </>,
    }] satisfies FormStep[]),
    {
      title: edit ? "Quer mudar as orientações?" : "Quer acrescentar algo?", lead: edit?.booked ? "Alguém já reservou, então o período não muda. Para mudar, cancele a reserva primeiro." : "Opcional. Se não precisar, é só tocar em Próximo.",
      body: <>
        <TextArea label="Orientações para quem vai usar" name="notes" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} hint="Por exemplo: a tag do portão está na portaria. Aparece na página do convite." />
        {spot.allowCommunity && <Check name="visibility" value="community" checked={community} onChange={(e) => setCommunity(e.target.checked)} label="Mostrar também aos moradores do condomínio" />}
      </>,
    },
    {
      title: "Está tudo certo?", lead: edit ? "O link que você já enviou continua valendo." : "Depois de liberar, você envia o link pelo WhatsApp.",
      body: <div className="card"><p className="font-display text-3xl font-light">Vaga {spot.label}</p><Rows items={[["Início", say(start)], ["Término", say(end)], ["Duração", hours > 0 ? length(hours) : ""], ["Quem pode ver", community && spot.allowCommunity ? "Quem tem o link e moradores" : "Somente quem tem o link"], ...(notes.trim() ? [["Orientações", notes] as [string, string]] : [])]} /></div>,
    },
  ];
  return <FormWizard action={edit ? updateReleaseAction : createReleaseAction} hidden={edit ? { id: edit.id } : preset ? { spotId: preset } : undefined} steps={steps} submit={edit ? "Salvar alterações" : "Liberar vaga"} exit={<Link href={edit ? `/app/liberacoes/${edit.id}` : "/app/vagas"} className="btn btn-sm text-muted">Sair</Link>} />;
}

function SpotCards({ spots, id, onPick }: { spots: Spot[]; id: string; onPick: (id: string) => void }) {
  const error = useContext(FormContext).state.fields?.spotId;
  return (
    <fieldset className="grid gap-4" aria-describedby={error && !id ? "vaga-erro" : undefined}><legend className="sr-only">Vaga</legend>
      {spots.map((s) => (
        <label key={s.id} className={`card flex min-h-24 cursor-pointer items-center gap-4 transition has-focus-visible:outline-3 has-focus-visible:outline-brand ${id === s.id ? "border-brand bg-brand-soft ring-2 ring-brand ring-inset" : "hover:border-brand"}`}>
          <input type="radio" name="spotId" value={s.id} checked={id === s.id} onChange={() => onPick(s.id)} className="sr-only" />
          <CircleParking size={32} strokeWidth={1.5} className="shrink-0 text-brand" aria-hidden />
          <span className="flex-1"><strong className="font-display text-2xl font-medium">Vaga {s.label}</strong><br /><span className={id === s.id ? "text-ink" : "text-muted"}>{s.place}</span></span>
          {id === s.id && <Tick size={26} className="text-brand" aria-hidden />}
        </label>))}
      {error && !id && <p id="vaga-erro" role="alert" className="text-busy">{error}</p>}
    </fieldset>
  );
}
