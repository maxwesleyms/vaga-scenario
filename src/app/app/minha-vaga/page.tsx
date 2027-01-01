import { redirect } from "next/navigation";
import { postponeChoiceAction } from "@/actions/app";
import { SpotPicker } from "@/components/spot-picker";
import { PageHead } from "@/components/ui";
import { db } from "@/db";
import { requireUser } from "@/server/session";
import { choiceSpots, pendingChoices } from "@/server/spot-choice";

export const metadata = { title: "Escolha da vaga" };
export default async function Page() {
  const a = await requireUser(), [unit] = await pendingChoices(db, a.user.id);
  if (!unit) redirect("/app");
  const count = unit.total - unit.linked, many = count > 1;
  const spots = await choiceSpots(db, unit.condominiumId);
  return (
    <>
      <PageHead title={many ? `Quais são as suas ${count} vagas?` : unit.linked ? "Qual é a vaga que falta?" : "Qual é a sua vaga?"} action={<form action={postponeChoiceAction}><button className="btn btn-quiet">Escolher depois</button></form>}>
        {unit.condominium}. {unit.block}, apto {unit.number}. {many ? `Escolha as ${count} antes de confirmar. ` : ""}A escolha é feita uma única vez. Se {many ? "alguma vaga" : "a vaga"} não aparecer ou não estiver livre, deixe para depois e fale com a administração.
      </PageHead>
      <SpotPicker key={unit.apartmentId} apartmentId={unit.apartmentId} block={unit.block} number={unit.number} count={count} canDecline={!unit.linked} spots={spots} />
    </>
  );
}
