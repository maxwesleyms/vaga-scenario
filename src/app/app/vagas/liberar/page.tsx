import Link from "next/link";
import { ReleaseForm } from "@/components/release-form";
import { Empty, PageHead } from "@/components/ui";
import { can } from "@/server/access";
import { mySpots } from "@/server/queries";
import { requireUser } from "@/server/session";

export const metadata = { title: "Liberar vaga" };
export default async function Page({ searchParams }: PageProps<"/app/vagas/liberar">) {
  const a = await requireUser(), q = await searchParams;
  const list = (await mySpots(a.user.id)).filter(({ spot, condo }) => spot.active && condo.active && can(a, "liberacoes.criar", condo.id));
  const spots = list.map(({ spot, condo }) => ({ id: spot.id, label: spot.identifier, condominium: condo.name, allowCommunity: condo.allowCommunity, from: condo.allowedFrom, to: condo.allowedTo, maxHours: condo.maxDurationHours, timezone: condo.timezone }));
  return (
    <div className="mx-auto max-w-xl"><PageHead title="Liberar vaga">Escolha o período em que ela pode ser usada.</PageHead>
      {spots.length ? <div className="card"><ReleaseForm spots={spots} initial={typeof q.vaga === "string" ? q.vaga : undefined} now={new Date().getTime()} /></div> : <Empty title="Você não tem vagas para liberar"><Link className="link" href="/app/vagas">Pedir vínculo com uma vaga</Link></Empty>}
    </div>
  );
}
