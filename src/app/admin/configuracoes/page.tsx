import { globalSettingsAction, saveRulesAction } from "@/actions/admin";
import { CondoTabs } from "@/components/admin";
import { ActionForm, Check, Field, Submit, TextArea } from "@/components/form";
import { PageHead } from "@/components/ui";
import { db } from "@/db";
import { can } from "@/server/access";
import { adminCondos } from "@/server/admin-queries";
import { requireAdmin } from "@/server/session";
import { getSettings } from "@/server/settings";

export const metadata = { title: "Configurações" };
export default async function Page({ searchParams }: PageProps<"/admin/configuracoes">) {
  const a = await requireAdmin("configuracoes.ver"), q = await searchParams, [condos, s] = await Promise.all([adminCondos(a, "configuracoes.ver"), getSettings(db)]), c = condos.find((x) => x.id === q.c) ?? condos[0];
  return (
    <><PageHead title="Configurações" />
      {c && <section className="mb-10"><h2 className="mb-3">Regras de {c.name}</h2><CondoTabs condos={condos} current={c.id} path="/admin/configuracoes" />
        <ActionForm key={c.id} action={saveRulesAction} hidden={{ id: c.id }} className="card grid gap-4 sm:grid-cols-2">
          <Field label="Entradas e saídas a partir de" name="allowedFrom" type="time" defaultValue={c.allowedFrom} /><Field label="Até" name="allowedTo" type="time" defaultValue={c.allowedTo} />
          <Field label="Duração máxima, em horas" name="maxDurationHours" type="number" min={1} max={720} defaultValue={c.maxDurationHours} /><Field label="Liberações abertas por morador" name="maxActiveReleases" type="number" min={1} max={100} defaultValue={c.maxActiveReleases} />
          <Field label="Remover dados de quem usou após, em dias" name="retentionDays" type="number" min={7} max={730} defaultValue={c.retentionDays} />
          <div className="sm:col-span-2"><Check name="requiresApproval" defaultChecked={c.requiresApproval} label="O morador precisa aprovar cada utilização" /><Check name="requirePlate" defaultChecked={c.requirePlate} label="Exigir a placa do veículo" /><Check name="allowCommunity" defaultChecked={c.allowCommunity} label="Permitir oferecer vagas a todos os moradores" /></div>
          <div className="sm:col-span-2"><TextArea label="Regras de utilização" name="rulesText" rows={8} maxLength={4000} defaultValue={c.rulesText} hint={`Exibidas antes da confirmação. Versão atual: ${c.rulesVersion}. Mudanças no texto geram nova versão.`} /></div>
          {can(a, "configuracoes.editar", c.id) && <Submit>Salvar regras</Submit>}</ActionForm></section>}
      {can(a, "configuracoes.editar") && <section><h2 className="mb-3">Configurações globais</h2><ActionForm action={globalSettingsAction} className="card grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Check name="signup_open" defaultChecked={s.signup_open === "true"} label="Permitir que moradores criem conta (sujeita a autorização)" /></div>
        <Field label="Responsável pelo tratamento de dados" name="controller_name" defaultValue={s.controller_name} hint="Nome exibido na Política de Privacidade." /><Field label="E-mail de privacidade" name="privacy_email" type="email" defaultValue={s.privacy_email} hint="Recebe as solicitações LGPD." />
        <Field label="Guardar auditoria por, em dias" name="audit_retention_days" type="number" min={30} max={3650} defaultValue={s.audit_retention_days} /><span className="sm:col-span-2"><Submit>Salvar configurações</Submit></span></ActionForm></section>}</>
  );
}
