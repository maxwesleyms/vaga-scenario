import { BrandProvider } from "@/components/brand";
import { SiteShell } from "@/components/site-shell";
import { db } from "@/db";
import { brandOf } from "@/lib/brand";
import { getReservation } from "@/server/reservations";

export default async function ReservationLayout({ children, params }: LayoutProps<"/r/[token]">) {
  const row = await getReservation(db, (await params).token);
  return <BrandProvider brand={brandOf(row?.condo)}><SiteShell>{children}</SiteShell></BrandProvider>;
}
