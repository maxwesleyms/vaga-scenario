import type { Metadata } from "next";
import { firstAccessAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Field, Submit } from "@/components/form";

export const metadata: Metadata = { title: "Primeiro acesso" };
export default function Page() {
  return (
    <AuthCard title="Primeiro acesso" lead="Informe o e-mail que recebeu o convite. Enviaremos um novo link para você definir sua senha.">
      <ActionForm action={firstAccessAction}><Field label="E-mail" name="email" type="email" autoComplete="username" autoCapitalize="none" required /><Submit>Enviar link de ativação</Submit></ActionForm>
    </AuthCard>
  );
}
