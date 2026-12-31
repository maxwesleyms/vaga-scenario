import type { Metadata } from "next";
import { startResetAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Field, Submit } from "@/components/form";

export const metadata: Metadata = { title: "Recuperar senha" };
export default function Page() {
  return (
    <AuthCard title="Criar nova senha" lead="Se houver uma conta com este e-mail, enviaremos um código.">
      <ActionForm action={startResetAction}><Field label="E-mail" name="email" type="email" autoComplete="username" autoCapitalize="none" required /><Submit>Receber código</Submit></ActionForm>
    </AuthCard>
  );
}
