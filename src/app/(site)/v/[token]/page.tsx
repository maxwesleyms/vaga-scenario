import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { reserveByLinkAction } from "@/actions/app";
import { ActionForm, Check, Field, Submit } from "@/components/form";
import { SpotLocation } from "@/components/spot-location";
import { Tutorial } from "@/components/tutorial";
import { Empty, Notice, Rows } from "@/components/ui";
import { db } from "@/db";
import { formatDate, formatTime } from "@/lib/time";
import { VISITOR_STEPS } from "@/lib/tutorial-steps";
import { getInvitation } from "@/server/reservations";
import { getCurrent } from "@/server/session";

export const metadata: Metadata = { title: "Convite para usar uma vaga", robots: { index: false }, openGraph: { title: "Vaga Scenario", description: "Uma vaga foi disponibilizada para você." } };
const CLOSED = { cancelled: ["Esta liberação foi cancelada", "Fale com quem enviou o convite."], expired: ["O período desta vaga já terminou", "Peça um novo link, se ainda precisar."], taken: ["Esta vaga já foi reservada", "Se foi você, abra o link da sua reserva."] } as const;

export default async function Page({ params }: PageProps<"/v/[token]">) {
  const { token } = await params;
  const [i, user] = await Promise.all([getInvitation(db, token), getCurrent()]);
  if (!i) notFound();
  const own = user?.user.id === i.ownerId;
  return (
    <div className="mx-auto max-w-5xl px-4 pb-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 py-4"><p className="text-muted">Uma vaga foi disponibilizada para você</p>{i.state === "open" && <Tutorial profile="visitante" steps={VISITOR_STEPS} done={own} />}</div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card" data-tour="vaga">
          <h1 className="text-[2.75rem]">Vaga {i.spot}</h1>
          <Rows items={[["Condomínio", i.condominium], ...(i.address ? [["Endereço", i.address] as [string, string]] : []), ...(i.location ? [["Localização", i.location] as [string, string]] : [])]} />
          <div className="mt-2 grid grid-cols-2 gap-4 border-t border-line pt-4" data-tour="horarios">
            {([["Início", i.startsAt], ["Término", i.endsAt]] as const).map(([l, d]) => <p key={l}><span className="text-sm text-muted">{l}</span><br /><span className="font-display text-3xl font-light tabular-nums">{formatTime(d, i.timezone)}</span><br />{formatDate(d, i.timezone)}</p>)}
          </div>
          {i.plan && <SpotLocation plan={i.plan} identifier={i.spot} floor={i.floor} />}
          {i.notes && <><h2 className="mt-5">Orientações do morador</h2><p className="mt-1 whitespace-pre-line text-muted">{i.notes}</p></>}
        </section>
        <section className="card" data-tour="confirmar">
          {i.state !== "open" ? <Empty title={CLOSED[i.state][0]}>{CLOSED[i.state][1]}</Empty> : own ? <Empty title="Esta liberação é sua"><Link className="link" href="/app">Voltar ao painel</Link></Empty> : <>
            <h2>Confirme sua utilização</h2>
            {i.requiresApproval && <p className="mt-1 text-muted">O morador precisa aprovar antes da confirmação.</p>}
            {user ? <Notice>Conectado como {user.user.name}.</Notice> : <p className="mt-1 text-sm text-muted">Já é morador? <Link className="link" href={`/entrar?next=/v/${token}`}>Entre na sua conta</Link></p>}
            <ActionForm action={reserveByLinkAction} hidden={{ token, rulesVersion: String(i.rulesVersion) }} className="mt-4 grid gap-4">
              {user && <Check name="useAccount" defaultChecked label="Guardar esta reserva na minha conta" />}
              <Field label="Seu nome" name="name" autoComplete="name" defaultValue={user?.user.name} required />
              <Field label="WhatsApp ou e-mail" name="contact" defaultValue={user?.user.email} autoCapitalize="none" hint="Só o morador que liberou a vaga e a administração podem consultar." required />
              {i.requirePlate && <Field label="Placa do veículo" name="plate" autoCapitalize="characters" maxLength={8} required />}
              <Check name="emailOptIn" label="Quero receber os avisos desta reserva por e-mail (se informei um e-mail)" />
              <div data-tour="regras" className="rounded-xl bg-sunken p-4"><h3>Regras de utilização</h3><p className="mt-1 max-h-48 overflow-y-auto text-sm whitespace-pre-line text-muted" tabIndex={0}>{i.rulesText || "Use a vaga somente no período autorizado e respeite a sinalização da garagem."}</p></div>
              <Check name="accept">Li e aceito as regras e a <Link className="link" href="/privacidade" target="_blank">Política de Privacidade</Link></Check>
              <Submit>{i.requiresApproval ? "Pedir para usar a vaga" : "Confirmar utilização"}</Submit>
            </ActionForm>
          </>}
        </section>
      </div>
    </div>
  );
}
