import type { CalendarEvent } from "@/lib/calendar";
import { appUrl } from "./email";
import type { getReservation } from "./reservations";

export const reservationEvent = (row: NonNullable<Awaited<ReturnType<typeof getReservation>>>, token: string): CalendarEvent => ({
  uid: row.reservation.id, start: row.reservation.startsAt, end: row.reservation.endsAt, updated: new Date(), spot: row.spot.identifier, condominium: row.condo.name,
  location: row.spot.location || row.condo.address || "Consulte a reserva", url: `${appUrl()}/r/${token}`, cancelled: row.reservation.status === "cancelled",
});
