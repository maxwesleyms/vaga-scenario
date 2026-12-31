import type { Metadata } from "next";
import { lgpdRequestAction } from "@/actions/app";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Field, Select, Submit, TextArea } from "@/components/form";

export const metadata: Metadata = { title: "Seus direitos (LGPD)" };
export default function Page() {
  return (
    <AuthCard wide title="Solicitações sobre seus dados" lead="Use este canal para exercer seus direitos previstos na LGPD. Você receberá um número de protocolo.">
      <ActionForm action={lgpdRequestAction} reset>
        <Field label="Nome completo" name="name" autoComplete="name" required /><Field label="E-mail para resposta" name="email" type="email" autoComplete="email" required />
        <Select label="O que você precisa" name="kind" defaultValue=""><option value="">Selecione</option><option value="acesso">Saber quais dados vocês têm</option><option value="correcao">Corrigir dados</option><option value="exclusao">Excluir ou anonimizar dados</option><option value="portabilidade">Receber uma cópia dos dados</option><option value="revogacao">Revogar consentimento</option><option value="informacao">Outras informações</option></Select>
        <TextArea label="Descreva o pedido" name="message" rows={5} maxLength={2000} hint="Não envie documentos nem senhas por aqui." /><Submit>Enviar solicitação</Submit>
      </ActionForm>
    </AuthCard>
  );
}
