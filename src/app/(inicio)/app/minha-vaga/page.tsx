import { redirect } from "next/navigation";
import { SpotWizard } from "@/components/spot-wizard";
import { db } from "@/db";
import { requireUser } from "@/server/session";
import { choiceSpots, pendingChoices } from "@/server/spot-choice";

export const metadata = { title: "Escolha da vaga" };
/** Fica fora do layout do painel: no primeiro uso, a tela mostra só o passo atual. */
export default async function Page() {
  const a = await requireUser(), [unit] = await pendingChoices(db, a.user.id);
  if (!unit) redirect("/app");
  return <SpotWizard key={unit.apartmentId} unit={{ id: unit.apartmentId, block: unit.block, number: unit.number, condominium: unit.condominium }}
    name={a.user.name.split(" ")[0]!} count={unit.total - unit.linked} first={!unit.linked} spots={await choiceSpots(db, unit.condominiumId)} />;
}
