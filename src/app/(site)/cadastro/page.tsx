import type { Metadata } from "next";
import Link from "next/link";
import { signupAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Check, Field, PasswordField, Submit } from "@/components/form";
import { Empty } from "@/components/ui";
import { UnitPicker } from "@/components/unit-picker";
import { db } from "@/db";
import { signupOptions } from "@/server/queries";
import { getSettings } from "@/server/settings";

export const metadata: Metadata = { title: "Criar conta" };
export default async function Page() {
  const [options, s] = await Promise.all([signupOptions(), getSettings(db)]);
  const open = s.signup_open === "true" && options.length > 0;
  return (
    <AuthCard wide title="Criar conta de morador" lead="Depois de confirmar o e-mail, a administração do condomínio autoriza seu acesso." foot={<Link className="link inline-flex min-h-11 items-center" href="/entrar">Já tenho conta</Link>}>
      {!open ? <Empty title="O cadastro não está aberto">Peça um convite à administração do seu condomínio.</Empty> : (
        <ActionForm action={signupAction}>
          <Field label="Nome completo" name="name" autoComplete="name" required />
          <Field label="E-mail" name="email" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" required />
          <UnitPicker options={options} />
          <PasswordField label="Senha" name="password" autoComplete="new-password" hint="Pelo menos 10 caracteres." required />
          <PasswordField label="Confirmar senha" name="confirm" autoComplete="new-password" required />
          <Check name="accept">Li e aceito os <Link className="link" href="/termos" target="_blank">Termos de Uso</Link> e a <Link className="link" href="/privacidade" target="_blank">Política de Privacidade</Link></Check>
          <Submit>Receber código por e-mail</Submit>
        </ActionForm>
      )}
    </AuthCard>
  );
}
