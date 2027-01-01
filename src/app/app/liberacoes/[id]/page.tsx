import { MessageCircle, Pencil } from "lucide-react";
import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelReleaseAction, cancelReservationAction, decideReservationAction, revealContactAction, rotateLinkAction } from "@/actions/app";
import { ActionForm, Submit } from "@/components/form";
import { CopyButton } from "@/components/share";
import { Empty, Notice, PageHead, ReservationBadge, Rows } from "@/components/ui";
import { db } from "@/db";
import { condominiums, releases, reservations, spots, users } from "@/db/schema";
import { formatDateTime } from "@/lib/time";
import { shareMessage, whatsappUrl } from "@/lib/whatsapp";
import { releaseToken } from "@/server/crypto";
import { appUrl } from "@/server/email";
import { managesRelease } from "@/server/household";
import { requireUser } from "@/server/session";

export const metadata = { title: "Liberação" };
export default async function Page({ params, searchParams }: PageProps<"/app/liberacoes/[id]">) {
  const a = await requireUser(), { id } = await params, q = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [row] = await db.select({ r: releases, spot: spots, condo: condominiums, by: users.name }).from(releases).innerJoin(users, eq(users.id, releases.createdBy)).innerJoin(spots, eq(spots.id, releases.spotId)).innerJoin(condominiums, eq(condominiums.id, releases.condominiumId))
    .where(and(eq(releases.id, id), managesRelease(a.user.id)));
  if (!row) notFound();
  const { r, spot, condo, by } = row, tz = condo.timezone;
  const uses = await db.select().from(reservations).where(eq(reservations.releaseId, id)).orderBy(desc(reservations.createdAt));
  const ended = r.endsAt <= new Date(), open = r.status === "active" && !ended;
  const taken = uses.some((u) => ["pending", "confirmed"].includes(u.status));
  const url = `${appUrl()}/v/${releaseToken(r.id, r.linkVersion)}`;
  const text = shareMessage({ spot: spot.identifier, condominium: condo.name, location: spot.location, start: r.startsAt, end: r.endsAt, timeZone: tz, url });
  return (
    <div className="mx-auto max-w-3xl">
      <PageHead title={`Vaga ${spot.identifier}`}>{open ? (taken ? "Liberada e com utilização marcada." : "Liberada. Falta alguém confirmar o uso.") : r.status === "cancelled" ? "Liberação cancelada." : "Liberação encerrada."}</PageHead>
      {q.nova && open && !taken && <Notice>Vaga liberada. Agora envie o link para quem vai usar.</Notice>}
      {q.alterada && open && <Notice>Alterações salvas. O link continua o mesmo{!taken && "; se já enviou a mensagem, avise quem recebeu"}.</Notice>}
      <div className="grid gap-6">
        <section className="card"><Rows items={[["Condomínio", condo.name], ["Início", formatDateTime(r.startsAt, tz)], ["Término", formatDateTime(r.endsAt, tz)], ...(r.createdBy !== a.user.id ? [["Liberada por", by] as [string, string]] : []), ["Quem pode ver", r.visibility === "community" ? "Quem tem o link e moradores" : "Somente quem tem o link"], ...(r.notes ? [["Orientações", r.notes] as [string, string]] : [])]} />
          {open && <div className="mt-3 flex flex-wrap items-start gap-3"><Link href={`/app/liberacoes/${id}/editar`} className="btn btn-quiet"><Pencil size={18} aria-hidden />Alterar</Link><ActionForm action={cancelReleaseAction} hidden={{ id }} confirm={taken ? "Cancelar a liberação e a reserva já feita? Quem reservou será avisado." : "Cancelar esta liberação?"} className="grid gap-2"><Submit className="btn btn-danger">Cancelar liberação</Submit></ActionForm></div>}
        </section>
        {open && !taken && <section className="card"><h2>Compartilhar</h2><p className="mt-1 text-muted">A primeira pessoa que confirmar pelo link fica com a vaga.</p>
          <div className="mt-4 flex flex-wrap items-start gap-3">
            <a className="btn btn-primary" href={whatsappUrl(text)} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden />Compartilhar pelo WhatsApp</a><CopyButton text={url} label="Copiar link" />
            <ActionForm action={rotateLinkAction} hidden={{ id }} confirm="Gerar um novo link? O atual deixa de funcionar." className="grid gap-2"><Submit className="btn btn-quiet">Trocar link</Submit></ActionForm>
          </div>
          <details className="mt-3"><summary className="link flex min-h-11 items-center">Ver mensagem</summary><pre className="mt-2 rounded-xl bg-sunken p-4 font-sans text-sm break-words whitespace-pre-wrap">{text}</pre></details>
        </section>}
        <section className="card"><h2>Utilização</h2>
          {uses.length ? <ul className="divide-y divide-line">{uses.map((u) => <li key={u.id} className="grid gap-3 py-4">
            <p className="flex flex-wrap justify-between gap-2"><span className="font-medium">{u.guestName}</span><ReservationBadge status={u.status === "confirmed" && ended ? "completed" : u.status} /></p>
            <div className="flex flex-wrap items-start gap-3">
              {u.status === "pending" && !ended && (["approve", "reject"] as const).map((d) => <ActionForm key={d} action={decideReservationAction} hidden={{ id: u.id, decision: d }} className=""><Submit className={d === "approve" ? "btn btn-primary btn-sm" : "btn btn-danger btn-sm"}>{d === "approve" ? "Aprovar" : "Recusar"}</Submit></ActionForm>)}
              {!u.anonymizedAt && <ActionForm action={revealContactAction} hidden={{ id: u.id }} className="grid gap-1"><Submit className="btn btn-quiet btn-sm">Ver contato</Submit></ActionForm>}
              {u.status === "confirmed" && !ended && <ActionForm action={cancelReservationAction} hidden={{ id: u.id }} confirm="Cancelar esta reserva? A pessoa será avisada e a vaga continua liberada." className=""><Submit className="btn btn-danger btn-sm">Cancelar reserva</Submit></ActionForm>}
            </div></li>)}</ul> : <div className="mt-3"><Empty title="Ninguém confirmou ainda" /></div>}
        </section>
        {ended && r.createdBy === a.user.id && uses.some((u) => u.status === "completed" || u.status === "confirmed") && <Link className="link" href="/app/avaliacoes">Avaliar esta utilização</Link>}
      </div>
    </div>
  );
}
