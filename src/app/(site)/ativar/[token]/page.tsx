import type { Metadata } from "next";
import Link from "next/link";
import { finishInviteAction, startInviteAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Check, CodeField, Field, PasswordField, Submit } from "@/components/form";
import { Empty, Rows } from "@/components/ui";
import { db } from "@/db";
import { findInvite } from "@/server/auth";

export const metadata: Metadata = { title: "Ativar acesso", robots: { index: false } };
export default async function Page({ params }: PageProps<"/ativar/[token]">) {
  const { token } = await params;
  const i = await findInvite(db, token);
  if (!i) return <AuthCard title="Convite indisponível"><Empty title="Este convite expirou, foi substituído ou já foi usado"><Link className="link" href="/primeiro-acesso">Pedir um novo link</Link></Empty></AuthCard>;
  return (
    <AuthCard title="Ative seu acesso" wide>
      <Rows items={[["E-mail", i.invite.email], ["Perfil", i.role], ...(i.condominium ? [["Condomínio", i.condominium] as [string, string]] : [])]} />
      <h2 className="mt-5">1. Confirme seu e-mail</h2>
      <ActionForm action={startInviteAction} hidden={{ token }} className="mt-3 grid gap-3"><Submit className="btn btn-quiet">Enviar código</Submit></ActionForm>
      <ActionForm action={finishInviteAction} hidden={{ token }} className="mt-4 grid gap-4">
        <CodeField />
        <h2 className="mt-3">2. Defina sua senha</h2>
        <Field label="Nome completo" name="name" defaultValue={i.invite.name} autoComplete="name" required />
        <input type="email" name="username" autoComplete="username" defaultValue={i.invite.email} readOnly hidden />
        <PasswordField label="Senha" name="password" autoComplete="new-password" hint="Pelo menos 10 caracteres." required /><PasswordField label="Confirmar senha" name="confirm" autoComplete="new-password" required />
        <Check name="accept">Li e aceito os <Link className="link" href="/termos" target="_blank">Termos de Uso</Link> e a <Link className="link" href="/privacidade" target="_blank">Política de Privacidade</Link></Check>
        <Submit>Ativar acesso</Submit>
      </ActionForm>
    </AuthCard>
  );
}
