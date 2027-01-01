"use client";
import { Building2, Check as Tick } from "lucide-react";
import Link from "next/link";
import { useContext, useState } from "react";
import { addUnitAction } from "@/actions/app";
import { Field, FormContext } from "./form";
import { Rows } from "./ui";
import type { UnitOptions } from "./unit-picker";
import { type FormStep, FormWizard } from "./wizard";

/** Pedir vínculo com uma unidade, uma pergunta por tela. O que só tem uma opção já vem respondido. */
export function UnitWizard({ options }: { options: UnitOptions }) {
  const [condoId, setCondo] = useState(options.length === 1 ? options[0]!.id : ""), [blockId, setBlock] = useState(""), [apartment, setApartment] = useState("");
  const condo = options.find((o) => o.id === condoId), blocks = condo?.blocks ?? [];
  const block = blocks.length === 1 ? blocks[0] : blocks.find((b) => b.id === blockId);
  const steps: FormStep[] = [
    ...(options.length > 1 ? [{
      title: "Em qual condomínio?", check: () => (condo ? undefined : { condominiumId: "Escolha o condomínio" }),
      body: <Cards legend="Condomínio" name="condominiumId" items={options} value={condoId} onPick={(id) => { setCondo(id); setBlock(""); }} />,
    }] : []),
    ...(options.length > 1 || blocks.length > 1 ? [{
      title: "Qual é o bloco?", check: () => (block ? undefined : { blockId: "Escolha o bloco" }),
      body: <Cards legend="Bloco" name="blockId" items={blocks} value={block?.id ?? ""} onPick={setBlock} />,
    }] : []),
    { title: "Qual é o apartamento?", lead: block && `${condo!.name}, ${block.name}.`, body: <Field label="Número do apartamento" name="apartment" value={apartment} onChange={(e) => setApartment(e.target.value)} maxLength={20} autoComplete="off" required /> },
    {
      title: "Está tudo certo?", lead: "A administração do condomínio confere e autoriza. Avisaremos quando responderem.",
      body: <div className="card py-2"><Rows items={[["Condomínio", condo?.name], ["Bloco", block?.name], ["Apartamento", apartment.trim()]]} /></div>,
    },
  ];
  const hidden = { ...(options.length === 1 && { condominiumId: condoId, ...(blocks.length === 1 && { blockId: blocks[0]!.id }) }) };
  return <FormWizard action={addUnitAction} hidden={hidden} steps={steps} submit="Enviar pedido" exit={<Link href="/app/conta" className="btn btn-sm text-muted">Sair</Link>} />;
}

function Cards({ legend, name, items, value, onPick }: { legend: string; name: string; items: { id: string; name: string }[]; value: string; onPick: (id: string) => void }) {
  const error = useContext(FormContext).state.fields?.[name];
  return (
    <fieldset className="grid gap-4" aria-describedby={error && !value ? `${name}-erro` : undefined}><legend className="sr-only">{legend}</legend>
      {items.map((o) => (
        <label key={o.id} className={`card flex min-h-20 cursor-pointer items-center gap-4 transition has-focus-visible:outline-3 has-focus-visible:outline-brand ${value === o.id ? "border-brand bg-brand-soft ring-2 ring-brand ring-inset" : "hover:border-brand"}`}>
          <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onPick(o.id)} className="sr-only" />
          <Building2 size={28} strokeWidth={1.5} className="shrink-0 text-brand" aria-hidden />
          <strong className="min-w-0 flex-1 font-display text-2xl font-medium break-words">{o.name}</strong>
          {value === o.id && <Tick size={26} className="text-brand" aria-hidden />}
        </label>))}
      {error && !value && <p id={`${name}-erro`} role="alert" className="text-busy">{error}</p>}
    </fieldset>
  );
}
