import type { Metadata } from "next";
import Link from "next/link";
import { InviteWizard } from "@/components/account-wizards";
import { Bare } from "@/components/bare";
import { BrandProvider } from "@/components/brand";
import { Empty } from "@/components/ui";
import { db } from "@/db";
import { brandOf } from "@/lib/brand";
import { findInvite } from "@/server/auth";

export const metadata: Metadata = { title: "Ativar acesso", robots: { index: false } };
export default async function Page({ params }: PageProps<"/ativar/[token]">) {
  const { token } = await params;
  const i = await findInvite(db, token);
  if (!i) return <Bare title="Convite indisponível"><Empty title="Este convite expirou, foi substituído ou já foi usado"><Link className="link" href="/primeiro-acesso">Pedir um novo link</Link></Empty></Bare>;
  const brand = i.condominiumId && i.condominium ? brandOf({ id: i.condominiumId, name: i.condominium, logoVersion: i.logoVersion }) : null;
  return <BrandProvider brand={brand}><InviteWizard token={token} email={i.invite.email} name={i.invite.name} role={i.role} condominium={i.condominium} /></BrandProvider>;
}
