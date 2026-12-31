import type { Metadata } from "next";
import Link from "next/link";
import { finishResetAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, CodeField, PasswordField, Submit } from "@/components/form";

export const metadata: Metadata = { title: "Nova senha" };
export default function Page() {
  return (
    <AuthCard title="Defina a nova senha" lead="Use o código enviado ao seu e-mail. As sessões abertas serão encerradas." foot={<Link className="link inline-flex min-h-11 items-center" href="/recuperar">Pedir outro código</Link>}>
      <ActionForm action={finishResetAction}><CodeField />
        <PasswordField label="Nova senha" name="password" autoComplete="new-password" hint="Pelo menos 10 caracteres." required /><PasswordField label="Confirmar nova senha" name="confirm" autoComplete="new-password" required />
        <Submit>Salvar nova senha</Submit>
      </ActionForm>
    </AuthCard>
  );
}
