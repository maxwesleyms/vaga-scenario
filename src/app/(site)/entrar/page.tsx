import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loginAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Check, Field, PasswordField, Submit } from "@/components/form";
import { Notice } from "@/components/ui";
import { getCurrent } from "@/server/session";

export const metadata: Metadata = { title: "Entrar" };
export default async function Page({ searchParams }: PageProps<"/entrar">) {
  if (await getCurrent()) redirect("/app");
  const q = await searchParams;
  return (
    <AuthCard title="Entrar" foot={<><Link className="link inline-flex min-h-11 items-center" href="/recuperar">Esqueci minha senha</Link><Link className="link inline-flex min-h-11 items-center" href="/cadastro">Criar conta de morador</Link><Link className="link inline-flex min-h-11 items-center" href="/primeiro-acesso">Recebi um convite e é meu primeiro acesso</Link></>}>
      {q.ok === "senha" && <Notice>Senha criada. Entre com a nova senha.</Notice>}
      {q.ok === "excluida" && <Notice>Sua conta foi excluída e seus dados pessoais, removidos.</Notice>}
      <ActionForm action={loginAction} hidden={{ next: typeof q.next === "string" ? q.next : "" }}>
        <Field label="E-mail" name="email" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" required />
        <PasswordField label="Senha" name="password" autoComplete="current-password" required />
        <Check name="trusted" label="Permanecer conectado neste aparelho por 30 dias" />
        <Submit>Entrar</Submit>
      </ActionForm>
    </AuthCard>
  );
}
