import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrandProvider } from "@/components/brand";
import { RouteGuide } from "@/components/route-guide";
import { SiteShell } from "@/components/site-shell";
import { Empty, Rows } from "@/components/ui";
import { db } from "@/db";
import { brandOf } from "@/lib/brand";
import { routeTo } from "@/lib/route";
import { formatPeriod } from "@/lib/time";
import { getRoute } from "@/server/reservations";

export const metadata: Metadata = { title: "Caminho até a vaga", robots: { index: false }, openGraph: { title: "Caminho até a vaga", description: "Veja o carro entrar no condomínio e chegar à vaga." } };

/** Só o caminho: quem recebe este link não consulta nem cancela a reserva, e não vê o nome de ninguém. */
export default async function Page({ params }: PageProps<"/chegar/[token]">) {
  const i = await getRoute(db, (await params).token);
  if (!i) notFound();
  const route = i.valid ? routeTo(i.spot.plan, i.spot.floor) : null;
  return (
    <BrandProvider brand={brandOf(i.condo)}><SiteShell>
      <div className="mx-auto max-w-2xl px-4 pb-10 sm:px-6">
        {route ? <><h1>Vaga {i.spot.identifier}</h1>
          <div className="card mt-5"><Rows items={[["Condomínio", i.condo.name], ...(i.address ? [["Endereço", i.address] as [string, string]] : []), ["Período", formatPeriod(i.startsAt, i.endsAt, i.condo.timezone)]]} />
            <RouteGuide route={route} plan={i.spot.plan!} identifier={i.spot.identifier} floor={i.spot.floor} /></div></>
          : <><h1 className="mb-6">Caminho até a vaga</h1><Empty title="Este caminho não vale mais">A reserva terminou ou foi cancelada. Fale com quem enviou o link.</Empty></>}
      </div>
    </SiteShell></BrandProvider>
  );
}
