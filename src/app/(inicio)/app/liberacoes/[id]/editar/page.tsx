import { and, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bare } from "@/components/bare";
import { ReleaseWizard } from "@/components/release-wizard";
import { Empty } from "@/components/ui";
import { db } from "@/db";
import { condominiums, releases, reservations, spots } from "@/db/schema";
import { managesRelease } from "@/server/household";
import { requireUser } from "@/server/session";

export const metadata = { title: "Alterar liberação" };
export default async function Page({ params }: PageProps<"/app/liberacoes/[id]/editar">) {
  const a = await requireUser(), { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [row] = await db.select({ r: releases, spot: spots, condo: condominiums }).from(releases).innerJoin(spots, eq(spots.id, releases.spotId)).innerJoin(condominiums, eq(condominiums.id, releases.condominiumId))
    .where(and(eq(releases.id, id), managesRelease(a.user.id)));
  if (!row) notFound();
  const { r, spot, condo } = row, now = new Date();
  if (r.status !== "active" || r.endsAt <= now) return <Bare title={`Vaga ${spot.identifier}`}><Empty title="Esta liberação já foi encerrada"><Link className="link" href={`/app/liberacoes/${id}`}>Ver detalhes</Link></Empty></Bare>;
  const booked = (await db.$count(reservations, and(eq(reservations.releaseId, id), inArray(reservations.status, ["pending", "confirmed"])))) > 0;
  return <ReleaseWizard now={now.getTime()} edit={{ id, start: r.startsAt.getTime(), end: r.endsAt.getTime(), notes: r.notes, community: r.visibility === "community", booked }}
    spots={[{ id: spot.id, label: spot.identifier, place: condo.name, allowCommunity: condo.allowCommunity || r.visibility === "community", from: condo.allowedFrom, to: condo.allowedTo, maxHours: condo.maxDurationHours, timezone: condo.timezone }]} />;
}
