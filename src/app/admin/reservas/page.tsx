import Link from "next/link";
import { revealContactAction } from "@/actions/app";
import { cancelReservationAction } from "@/actions/app";
import { Pager, pageOf } from "@/components/admin";
import { ActionForm, Submit } from "@/components/form";
import { Empty, PageHead, ReservationBadge } from "@/components/ui";
import { RESERVATION_STATUS } from "@/lib/status";
import { formatPeriod } from "@/lib/time";
import { can } from "@/server/access";
import { listReservations, PAGE } from "@/server/admin-queries";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Reservas" };
export default async function Page({ searchParams }: PageProps<"/admin/reservas">) {
  const a = await requireAdmin("reservas.ver"), q = await searchParams, page = pageOf(q.p), s = String(q.s ?? ""), rows = await listReservations(a, s, page), now = new Date();
  return (
    <><PageHead title="Reservas">Consultas a contatos ficam registradas na auditoria.</PageHead>
      <nav aria-label="Situação" className="mb-4 flex flex-wrap gap-x-5">{[["", "Todas"], ...Object.entries(RESERVATION_STATUS)].map(([k, l]) => <Link key={k} href={`/admin/reservas?s=${k}`} aria-current={k === s ? "true" : undefined} className={`inline-flex min-h-11 items-center ${k === s ? "font-medium" : "link"}`}>{l}</Link>)}</nav>
      {rows.length ? <table className="table stack"><thead><tr><th>Vaga</th><th>Período</th><th>Quem usa</th><th>Situação</th><th>Ações</th></tr></thead><tbody>{rows.slice(0, PAGE).map(({ r, spot, condo, timezone }) => <tr key={r.id}>
        <td data-label="Vaga">{spot}<span className="text-muted">, {condo}</span></td><td data-label="Período">{formatPeriod(r.startsAt, r.endsAt, timezone)}</td><td data-label="Quem usa">{r.guestName}</td><td><ReservationBadge status={r.status} /></td>
        <td><span className="flex flex-wrap gap-2">{!r.anonymizedAt && <ActionForm action={revealContactAction} hidden={{ id: r.id }} className="grid gap-1"><Submit className="btn btn-quiet btn-sm">Ver contato</Submit></ActionForm>}{["pending", "confirmed"].includes(r.status) && r.endsAt > now && can(a, "reservas.cancelar", r.condominiumId) && <ActionForm action={cancelReservationAction} hidden={{ id: r.id }} confirm={`Cancelar a reserva da vaga ${spot}?`} className=""><Submit className="btn btn-danger btn-sm">Cancelar</Submit></ActionForm>}</span></td></tr>)}</tbody></table> : <Empty title="Nenhuma reserva nesta situação" />}
      <Pager page={page} more={rows.length > PAGE} path="/admin/reservas" query={{ s }} /></>
  );
}
