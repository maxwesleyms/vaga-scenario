import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bare } from "@/components/bare";
import { BrandProvider } from "@/components/brand";
import { ReserveWizard } from "@/components/reserve-wizard";
import { SpotSummary } from "@/components/spot-summary";
import { Tutorial } from "@/components/tutorial";
import { Empty } from "@/components/ui";
import { db } from "@/db";
import { VISITOR_STEPS } from "@/lib/tutorial-steps";
import { getInvitation, isOwnInvitation } from "@/server/reservations";
import { getCurrent } from "@/server/session";

export const metadata: Metadata = { title: "Convite para usar uma vaga", robots: { index: false }, openGraph: { title: "Vagas OneVolt", description: "Uma vaga foi disponibilizada para você." } };
const CLOSED = { cancelled: ["Esta liberação foi cancelada", "Fale com quem enviou o convite."], expired: ["O período desta vaga já terminou", "Peça um novo link, se ainda precisar."], taken: ["Esta vaga já foi reservada", "Se foi você, abra o link da sua reserva."] } as const;

export default async function Page({ params }: PageProps<"/v/[token]">) {
  const { token } = await params;
  const [i, user] = await Promise.all([getInvitation(db, token), getCurrent()]);
  if (!i) notFound();
  if (i.state !== "open") return <BrandProvider brand={i.brand}><Bare title={`Vaga ${i.spot}`}><Empty title={CLOSED[i.state][0]}>{CLOSED[i.state][1]}</Empty></Bare></BrandProvider>;
  if (user && (await isOwnInvitation(db, token, user.user.id))) return <BrandProvider brand={i.brand}><Bare title={`Vaga ${i.spot}`}><Empty title="Esta vaga é do seu apartamento"><Link className="link" href="/app">Voltar ao painel</Link></Empty></Bare></BrandProvider>;
  return <BrandProvider brand={i.brand}><ReserveWizard via={{ token }} title={`A vaga ${i.spot} foi liberada para você`} details={<SpotSummary i={i} />} rules={i.rulesText} rulesVersion={i.rulesVersion} requirePlate={i.requirePlate} requiresApproval={i.requiresApproval}
    user={user && { name: user.user.name, email: user.user.email }} exit={<Tutorial label="Como funciona" profile="visitante" steps={VISITOR_STEPS} done />} /></BrandProvider>;
}
