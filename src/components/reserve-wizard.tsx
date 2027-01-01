"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { reserveByLinkAction, reserveCommunityAction } from "@/actions/app";
import { Check, Field } from "./form";
import { type FormStep, FormWizard } from "./wizard";

/** Usar uma vaga: conferir, identificar-se e aceitar as regras. Serve ao convite por link e às vagas oferecidas no condomínio. */
export function ReserveWizard({ via, title, details, rules, rulesVersion, requirePlate, requiresApproval, user, exit }: {
  via: { token: string } | { releaseId: string }; title: string; details: ReactNode; rules: string; rulesVersion: number; requirePlate: boolean; requiresApproval: boolean;
  user?: { name: string; email: string } | null; exit?: ReactNode;
}) {
  const link = "token" in via;
  const plate = requirePlate && <Field label="Placa do veículo" name="plate" autoCapitalize="characters" autoComplete="off" maxLength={8} required />;
  const steps: FormStep[] = [
    { title, next: "Quero usar", body: details },
    ...(link || requirePlate ? [{
      title: link ? "Quem vai usar a vaga?" : "Qual é o veículo?", lead: link ? "Não é preciso criar conta." : undefined,
      body: link ? <>
        <Field label="Seu nome" name="name" autoComplete="name" defaultValue={user?.name} minLength={2} required />
        <Field label="WhatsApp ou e-mail" name="contact" defaultValue={user?.email} autoCapitalize="none" hint="Só os moradores da unidade que liberou a vaga e a administração podem consultar." required />
        {plate}
        <Check name="emailOptIn" label="Quero receber os avisos desta reserva por e-mail (se informei um e-mail)" />
        {user ? <Check name="useAccount" defaultChecked label={`Guardar esta reserva na conta de ${user.name}`} />
          : <p className="text-sm text-muted">Já é morador? <Link className="link" href={`/entrar?next=/v/${via.token}`}>Entre na sua conta</Link></p>}
      </> : plate,
    }] : []),
    {
      title: "Regras de utilização", lead: requiresApproval ? "O morador precisa aprovar antes da confirmação." : undefined,
      body: <>
        <p className="card max-h-[45dvh] overflow-y-auto whitespace-pre-line" tabIndex={0}>{rules || "Use a vaga somente no período autorizado e respeite a sinalização da garagem."}</p>
        {!link && <p className="text-sm text-muted">Seu nome e e-mail ficam visíveis para os moradores da unidade que liberou a vaga.</p>}
        <Check name="accept" required>Li e aceito as regras e a <Link className="link" href="/privacidade" target="_blank">Política de Privacidade</Link></Check>
      </>,
    },
  ];
  return <FormWizard action={link ? reserveByLinkAction : reserveCommunityAction} hidden={{ ...via, rulesVersion: String(rulesVersion) }} steps={steps} submit={requiresApproval ? "Pedir para usar a vaga" : "Confirmar utilização"} exit={exit} />;
}
