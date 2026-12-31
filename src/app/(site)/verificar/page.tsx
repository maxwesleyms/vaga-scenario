import type { Metadata } from "next";
import Link from "next/link";
import { verifySignupAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, CodeField, Submit } from "@/components/form";

export const metadata: Metadata = { title: "Confirmar e-mail" };
export default function Page() {
  return (
    <AuthCard title="Confirme seu e-mail" lead="Enviamos um código para o endereço informado." foot={<Link className="link inline-flex min-h-11 items-center" href="/cadastro">Não recebi: voltar e pedir outro código</Link>}>
      <ActionForm action={verifySignupAction}><CodeField /><Submit>Confirmar e entrar</Submit></ActionForm>
    </AuthCard>
  );
}
