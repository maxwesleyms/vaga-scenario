import Link from "next/link";
import { notFound } from "next/navigation";
import { confirmSensitiveAction } from "@/actions/app";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, CodeField, Submit } from "@/components/form";

const TEXT: Record<string, [string, string]> = { password: ["Confirme a nova senha", "Alterar senha"], email: ["Confirme o novo e-mail", "Alterar e-mail"], delete: ["Confirme a exclusão da conta", "Excluir conta definitivamente"] };
export const metadata = { title: "Confirmar alteração" };
export default async function Page({ searchParams }: PageProps<"/app/conta/confirmar">) {
  const type = String((await searchParams).tipo), t = Object.hasOwn(TEXT, type) ? TEXT[type]! : notFound();
  return <AuthCard title={t[0]} lead="Digite o código que enviamos por e-mail." foot={<Link className="link inline-flex min-h-11 items-center" href="/app/conta">Voltar sem alterar</Link>}><ActionForm action={confirmSensitiveAction} hidden={{ purpose: type }}><CodeField /><Submit className={type === "delete" ? "btn btn-danger" : "btn btn-primary"}>{t[1]}</Submit></ActionForm></AuthCard>;
}
