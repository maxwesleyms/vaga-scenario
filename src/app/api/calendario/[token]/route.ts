import { db } from "@/db";
import { buildIcs } from "@/lib/calendar";
import { reservationEvent } from "@/server/calendar-event";
import { getReservation } from "@/server/reservations";

export async function GET(req: Request, { params }: RouteContext<"/api/calendario/[token]">) {
  const { token } = await params;
  const row = await getReservation(db, token);
  if (!row || !["confirmed", "completed", "cancelled"].includes(row.reservation.status)) return new Response("Reserva não encontrada", { status: 404 });
  const mode = new URL(req.url).searchParams.has("baixar") ? "attachment" : "inline";
  return new Response(buildIcs(reservationEvent(row, token)), {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `${mode}; filename="vaga-${row.spot.identifier.replace(/[^\w-]/g, "")}.ics"` },
  });
}
