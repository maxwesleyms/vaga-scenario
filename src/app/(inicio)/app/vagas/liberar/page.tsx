import Link from "next/link";
import { Bare } from "@/components/bare";
import { ReleaseWizard } from "@/components/release-wizard";
import { Empty } from "@/components/ui";
import { can } from "@/server/access";
import { mySpots } from "@/server/queries";
import { requireUser } from "@/server/session";

export const metadata = { title: "Liberar vaga" };
export default async function Page({ searchParams }: PageProps<"/app/vagas/liberar">) {
  const a = await requireUser(), q = await searchParams;
  const list = (await mySpots(a.user.id)).filter(({ spot, condo }) => spot.active && condo.active && can(a, "liberacoes.criar", condo.id));
  if (!list.length) return <Bare title="Liberar vaga"><Empty title="Você não tem vagas para liberar"><Link className="link" href="/app/vagas">Ver minhas vagas</Link></Empty></Bare>;
  const spots = list.map(({ spot, condo }) => ({ id: spot.id, label: spot.identifier, place: [condo.name, spot.location].filter(Boolean).join(". "), allowCommunity: condo.allowCommunity, from: condo.allowedFrom, to: condo.allowedTo, maxHours: condo.maxDurationHours, timezone: condo.timezone }));
  return <ReleaseWizard spots={spots} initial={typeof q.vaga === "string" ? q.vaga : undefined} now={new Date().getTime()} />;
}
