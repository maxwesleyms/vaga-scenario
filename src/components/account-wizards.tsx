"use client";
import Link from "next/link";
import { startTransition, useActionState } from "react";
import { finishInviteAction, signupAction, startInviteAction } from "@/actions/auth";
import { Check, CodeField, Field, PasswordField } from "./form";
import { Rows } from "./ui";
import { type UnitOptions, UnitPicker } from "./unit-picker";
import { type FormStep, FormWizard } from "./wizard";

const same = (d: FormData): Record<string, string> | undefined => (d.get("password") === d.get("confirm") ? undefined : { confirm: "As senhas não são iguais" });
const password = <>
  <PasswordField label="Senha" name="password" autoComplete="new-password" hint="Pelo menos 10 caracteres." minLength={10} required />
  <PasswordField label="Confirmar senha" name="confirm" autoComplete="new-password" required />
  <Check name="accept" required>Li e aceito os <Link className="link" href="/termos" target="_blank">Termos de Uso</Link> e a <Link className="link" href="/privacidade" target="_blank">Política de Privacidade</Link></Check>
</>;

export function SignupWizard({ options }: { options: UnitOptions }) {
  const steps: FormStep[] = [
    { title: "Vamos criar sua conta", lead: "São três passos rápidos.", body: <><Field label="Nome completo" name="name" autoComplete="name" minLength={2} required /><Field label="E-mail" name="email" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" required /></> },
    { title: "Onde você mora?", lead: "A administração do condomínio confere e autoriza seu acesso.", body: <UnitPicker options={options} /> },
    { title: "Crie sua senha", lead: "Em seguida, enviamos um código para confirmar seu e-mail.", check: same, body: password },
  ];
  return <FormWizard action={signupAction} steps={steps} submit="Receber código por e-mail" exit={<Link href="/entrar" className="btn btn-sm text-muted">Já tenho conta</Link>} />;
}

export function InviteWizard({ token, email, name, role, condominium }: { token: string; email: string; name: string; role: string; condominium: string | null }) {
  const [sent, send, sending] = useActionState(startInviteAction, {});
  const ask = () => { const d = new FormData(); d.set("token", token); startTransition(() => send(d)); };
  const steps: FormStep[] = [
    { title: "Confirme seu e-mail", body: <>
      <div className="card py-2"><Rows items={[["E-mail", email], ["Perfil", role], ...(condominium ? [["Condomínio", condominium] as [string, string]] : [])]} /></div>
      <div className="grid gap-2"><button type="button" onClick={ask} aria-disabled={sending} aria-busy={sending} className="btn btn-quiet">{sent.ok ? "Enviar outro código" : "Enviar código"}</button>
        {sent.error ? <p role="alert" className="text-sm text-busy">{sent.error}</p> : sent.ok && <p role="status" className="text-sm text-available">{sent.message}</p>}</div>
      <CodeField autoFocus={false} />
    </> },
    { title: "Crie sua senha", check: same, body: <><Field label="Nome completo" name="name" defaultValue={name} autoComplete="name" minLength={2} required /><input type="email" name="username" autoComplete="username" defaultValue={email} readOnly hidden />{password}</> },
  ];
  return <FormWizard action={finishInviteAction} hidden={{ token }} steps={steps} submit="Ativar acesso" />;
}
