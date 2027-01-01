import type { Metadata } from "next";
import Link from "next/link";
import { Bare } from "@/components/bare";
import { SignupWizard } from "@/components/account-wizards";
import { Empty } from "@/components/ui";
import { db } from "@/db";
import { signupOptions } from "@/server/queries";
import { getSettings } from "@/server/settings";

export const metadata: Metadata = { title: "Criar conta" };
export default async function Page() {
  const [options, s] = await Promise.all([signupOptions(), getSettings(db)]);
  if (s.signup_open !== "true" || !options.length) return <Bare title="Criar conta de morador"><Empty title="O cadastro não está aberto">Peça um convite à administração do seu condomínio. <Link className="link" href="/entrar">Já tenho conta</Link></Empty></Bare>;
  return <SignupWizard options={options} />;
}
