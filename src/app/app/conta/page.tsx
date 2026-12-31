import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { addUnitAction, profileAction, revokeSessionAction, startDeleteAction, startEmailAction, startPasswordAction } from "@/actions/app";
import { ActionForm, Check, Field, PasswordField, Submit } from "@/components/form";
import { Preferences } from "@/components/preferences";
import { Notice, PageHead } from "@/components/ui";
import { UnitPicker } from "@/components/unit-picker";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { formatDateTime } from "@/lib/time";
import { myUnits, signupOptions } from "@/server/queries";
import { requireUser } from "@/server/session";

export const metadata = { title: "Conta" };
export default async function Page({ searchParams }: PageProps<"/app/conta">) {
  const a = await requireUser(), q = await searchParams;
  const [units, options, devices] = await Promise.all([myUnits(a.user.id), signupOptions(),
    db.select().from(sessions).where(and(eq(sessions.userId, a.user.id), isNull(sessions.revokedAt), gt(sessions.expiresAt, sql`now()`))).orderBy(desc(sessions.lastSeenAt))]);
  const current = <PasswordField label="Senha atual" name="currentPassword" autoComplete="current-password" required />;
  return (
    <><PageHead title="Conta" />{q.ok && <Notice>Alteração confirmada. As outras sessões foram encerradas.</Notice>}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card"><h2>Seus dados</h2><p className="mt-1 text-muted">{a.user.email}</p>
          <ActionForm action={profileAction} className="mt-4 grid gap-3"><Field label="Nome completo" name="name" defaultValue={a.user.name} autoComplete="name" required /><Check name="emailNotifications" defaultChecked={a.user.emailNotifications} label="Autorizo receber avisos por e-mail" /><Submit>Salvar</Submit></ActionForm></section>
        <section className="card"><h2>Aparência</h2><div className="mt-2 flex items-center justify-between"><p className="text-muted">Animações e modo escuro</p><Preferences /></div>
          <h2 className="mt-6">Unidades</h2><ul className="mt-2 divide-y divide-line">{units.map((u) => <li key={u.id} className="flex justify-between gap-3 py-2.5"><span>{u.condominium}, {u.block}, apto {u.number}</span><span className="text-muted">{{ active: "Autorizada", pending: "Aguardando", rejected: "Não autorizada" }[u.status]}</span></li>)}</ul>
          {options.length > 0 && <details className="mt-2"><summary className="link flex min-h-11 items-center">Pedir vínculo com outra unidade</summary><ActionForm action={addUnitAction} className="mt-3 grid gap-4"><UnitPicker options={options} /><Submit className="btn btn-quiet">Enviar pedido</Submit></ActionForm></details>}</section>
        <section className="card"><h2>Alterar senha</h2><ActionForm action={startPasswordAction} className="mt-4 grid gap-4">{current}<PasswordField label="Nova senha" name="password" autoComplete="new-password" hint="Pelo menos 10 caracteres." required /><PasswordField label="Confirmar nova senha" name="confirm" autoComplete="new-password" required /><Submit className="btn btn-quiet">Receber código</Submit></ActionForm></section>
        <section className="card"><h2>Alterar e-mail</h2><ActionForm action={startEmailAction} className="mt-4 grid gap-4">{current}<Field label="Novo e-mail" name="email" type="email" autoComplete="email" required hint="Enviaremos o código para o novo endereço." /><Submit className="btn btn-quiet">Receber código</Submit></ActionForm></section>
        <section className="card"><h2>Aparelhos conectados</h2><ul className="mt-2 divide-y divide-line">{devices.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><span>{s.device}{s.id === a.sessionId && " (este)"}<br /><span className="text-sm text-muted">{s.trusted ? "Confiável. " : ""}Usado em {formatDateTime(s.lastSeenAt)}</span></span>{s.id !== a.sessionId && <ActionForm action={revokeSessionAction} hidden={{ id: s.id }} className="" quiet><Submit className="btn btn-quiet btn-sm">Encerrar</Submit></ActionForm>}</li>)}</ul>
          {devices.length > 1 && <ActionForm action={revokeSessionAction} hidden={{ id: "" }} className="mt-3" confirm="Encerrar todas as outras sessões?"><Submit className="btn btn-danger btn-sm">Encerrar todas as outras</Submit></ActionForm>}</section>
        <section className="card"><h2>Privacidade</h2><p className="mt-1 text-muted">Baixe uma cópia dos seus dados ou exclua a conta.</p><a href="/api/meus-dados" className="btn btn-quiet mt-4" download>Baixar meus dados</a>
          <details className="mt-3"><summary className="flex min-h-11 items-center text-busy underline underline-offset-4">Excluir minha conta</summary><p className="my-3 text-muted">Suas liberações e reservas abertas serão canceladas e seus dados pessoais, removidos. Não é possível desfazer.</p><ActionForm action={startDeleteAction}>{current}<Submit className="btn btn-danger">Receber código para excluir</Submit></ActionForm></details></section>
      </div></>
  );
}
