import Link from "next/link";
import { Bare } from "@/components/bare";
import { ReserveWizard } from "@/components/reserve-wizard";
import { SpotSummary } from "@/components/spot-summary";
import { Empty } from "@/components/ui";
import { communityReleases } from "@/server/queries";
import { requireUser } from "@/server/session";

export const metadata = { title: "Usar uma vaga" };
export default async function Page({ params }: PageProps<"/app/disponiveis/[id]">) {
  const { id } = await params, row = (await communityReleases(await requireUser())).find((r) => r.release.id === id);
  if (!row) return <Bare title="Usar uma vaga"><Empty title="Esta vaga não está mais disponível"><Link className="link" href="/app/disponiveis">Ver outras vagas</Link></Empty></Bare>;
  if (row.busy) return <Bare title={`Usar a vaga ${row.spot}`}><Empty title="Você já tem uma vaga reservada neste período">Cada pessoa pode usar uma vaga por vez. Para trocar, cancele a outra primeiro. <Link className="link" href="/app/reservas">Ver minha reserva</Link></Empty></Bare>;
  const { release: r, spot, location, condo, plan, floor } = row;
  return <ReserveWizard via={{ releaseId: r.id }} title={`Usar a vaga ${spot}`} rules={condo.rulesText} rulesVersion={condo.rulesVersion} requirePlate={condo.requirePlate} requiresApproval={condo.requiresApproval}
    details={<SpotSummary i={{ spot, condominium: condo.name, location, startsAt: r.startsAt, endsAt: r.endsAt, timezone: condo.timezone, notes: r.notes, plan, floor }} />}
    exit={<Link href="/app/disponiveis" className="btn btn-sm text-muted">Sair</Link>} />;
}
