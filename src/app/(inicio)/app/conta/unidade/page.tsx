import Link from "next/link";
import { Bare } from "@/components/bare";
import { Empty } from "@/components/ui";
import { UnitWizard } from "@/components/unit-wizard";
import { signupOptions } from "@/server/queries";

export const metadata = { title: "Pedir vínculo com uma unidade" };
export default async function Page() {
  const options = await signupOptions();
  if (!options.length) return <Bare title="Pedir vínculo"><Empty title="Nenhum condomínio disponível"><Link className="link" href="/app/conta">Voltar para a conta</Link></Empty></Bare>;
  return <UnitWizard options={options.map(({ id, name, blocks }) => ({ id, name, blocks }))} />;
}
