import { redirect } from "next/navigation";
import { postponeChoiceAction } from "@/actions/app";
import { SpotPicker } from "@/components/spot-picker";
import { PageHead } from "@/components/ui";
import { db } from "@/db";
import { requireUser } from "@/server/session";
import { choiceSpots, pendingChoices } from "@/server/spot-choice";

export const metadata = { title: "Qual é a sua vaga?" };
export default async function Page() {
  const a = await requireUser(), [unit] = await pendingChoices(db, a.user.id);
  if (!unit) redirect("/app");
  const spots = await choiceSpots(db, unit.condominiumId);
  return (
    <>
      <PageHead title="Qual é a sua vaga?" action={<form action={postponeChoiceAction}><button className="btn btn-quiet">Escolher depois</button></form>}>
        {unit.condominium}. {unit.block}, apto {unit.number}. Você escolhe uma única vez. Se a vaga não aparecer ou não estiver livre, deixe para depois e fale com a administração.
      </PageHead>
      <SpotPicker key={unit.apartmentId} apartmentId={unit.apartmentId} block={unit.block} number={unit.number} spots={spots} />
    </>
  );
}
