import { CalendarPlus, Download } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { cancelReservationAction } from "@/actions/app";
import { ActionForm, Submit } from "@/components/form";
import { RatingPrompt } from "@/components/rating";
import { RouteGuide } from "@/components/route-guide";
import { CopyButton } from "@/components/share";
import { SpotLocation } from "@/components/spot-location";
import { Notice, ReservationBadge, Rows } from "@/components/ui";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { googleCalendarUrl, outlookCalendarUrl } from "@/lib/calendar";
import { routeTo } from "@/lib/route";
import { formatDateTime } from "@/lib/time";
import { routeMessage } from "@/lib/whatsapp";
import { reservationEvent } from "@/server/calendar-event";
import { routeToken } from "@/server/crypto";
import { appUrl } from "@/server/email";
import { getReservation } from "@/server/reservations";
import { maybeTick } from "@/server/scheduler";

export const metadata: Metadata = { title: "Sua reserva", robots: { index: false } };
export default async function Page({ params, searchParams }: PageProps<"/r/[token]">) {
  const { token } = await params;
  const row = await getReservation(db, token);
  if (!row) notFound();
  await maybeTick(db);
  const { reservation: r, spot, condo, release } = row, tz = condo.timezone, q = await searchParams;
  const ended = r.endsAt <= new Date(), alive = !ended && (r.status === "confirmed" || r.status === "pending");
  const status = r.status === "confirmed" && ended ? "completed" : r.status;
  // O caminho aparece depois da confirmação; enquanto o pedido está pendente, só a posição na planta.
  const route = alive && r.status === "confirmed" ? routeTo(spot.plan, spot.floor) : null, routeUrl = `${appUrl()}/chegar/${routeToken(r.id)}`;
  const event = reservationEvent(row, token);
  const news = await db.select().from(notifications).where(and(eq(notifications.reservationId, r.id))).orderBy(desc(notifications.createdAt)).limit(10);
  const title = { pending: "Pedido enviado", confirmed: "Reserva confirmada", completed: "Utilização encerrada", cancelled: "Reserva cancelada", rejected: "Pedido não aprovado" }[status];
  return (
    <div className="mx-auto max-w-5xl px-4 pb-10 sm:px-6">
      {q.nova && alive && <Notice>Guarde o endereço desta página: é por ela que você consulta ou cancela a reserva.</Notice>}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card" aria-label="Comprovante">
          <h1>{title}</h1>
          <p className="mt-3 font-display text-6xl font-light">{spot.identifier}</p>
          {route && <RouteGuide route={route} plan={spot.plan!} identifier={spot.identifier} floor={spot.floor}
            share={{ url: routeUrl, message: routeMessage({ spot: spot.identifier, condominium: condo.name, start: r.startsAt, end: r.endsAt, timeZone: tz, url: routeUrl }) }} />}
          <Rows items={[["Situação", <ReservationBadge key="s" status={status} />], ["Condomínio", condo.name], ...(spot.location ? [["Localização", spot.location] as [string, string]] : []),
            ["Início", formatDateTime(r.startsAt, tz)], ["Término", formatDateTime(r.endsAt, tz)], ["Reservada por", r.guestName], ["Comprovante", r.id.slice(0, 8).toUpperCase()]]} />
          {release.notes && alive && <p className="mt-3 whitespace-pre-line text-muted">{release.notes}</p>}
          {spot.plan && alive && !route && <SpotLocation plan={spot.plan} identifier={spot.identifier} floor={spot.floor} />}
          <div className="mt-5 flex flex-wrap gap-3">
            <CopyButton text={`${appUrl()}/r/${token}`} label="Copiar link da reserva" />
            {alive && <ActionForm action={cancelReservationAction} hidden={{ id: r.id, token }} confirm="Cancelar esta reserva? A vaga volta a ficar disponível." className=""><Submit className="btn btn-danger">Cancelar reserva</Submit></ActionForm>}
          </div>
        </section>
        <div className="grid gap-6">
          {status === "completed" && r.guestRating !== "dismissed" && (
            <section className="card"><h2>Avaliação</h2>{r.guestRating === "done" ? <p className="mt-2 text-muted">Obrigado, sua avaliação foi registrada.</p>
              : <div className="mt-3"><RatingPrompt id={r.id} rater="guest" token={token} spot={spot.identifier} auto={r.guestRating === "open"} /></div>}</section>
          )}
          {status === "confirmed" && (
            <section className="card">
              <h2>Leve para o seu calendário</h2>
              <p className="mt-1 text-muted">O arquivo do calendário inclui lembretes 1 hora antes do início e no término. No Google e no Outlook, confira os alertas ao salvar.</p>
              <div className="mt-4 grid gap-2.5">
                <a className="btn btn-quiet justify-start" href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer"><CalendarPlus size={18} aria-hidden />Adicionar ao Google Calendar</a>
                <a className="btn btn-quiet justify-start" href={outlookCalendarUrl(event)} target="_blank" rel="noopener noreferrer"><CalendarPlus size={18} aria-hidden />Adicionar ao Outlook</a>
                <a className="btn btn-quiet justify-start" href={`/api/calendario/${token}`}><CalendarPlus size={18} aria-hidden />Adicionar ao calendário do dispositivo</a>
                <a className="btn btn-quiet justify-start" href={`/api/calendario/${token}?baixar=1`}><Download size={18} aria-hidden />Baixar evento .ICS</a>
              </div>
              <p className="mt-3 text-sm text-muted">O evento só fica salvo depois que você confirmar no aplicativo de calendário.</p>
            </section>
          )}
          <section className="card"><h2>Avisos</h2>
            <ul className="mt-2 divide-y divide-line">{news.map((n) => <li key={n.id} className="py-3"><p className="font-medium">{n.title}</p>{n.body && <p className="text-muted">{n.body}</p>}<p className="text-sm text-muted">{formatDateTime(n.createdAt, tz)}</p></li>)}</ul>
          </section>
        </div>
      </div>
    </div>
  );
}
