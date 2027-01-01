import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Política de Privacidade" };
export default function Page() {
  return <LegalPage title="Política de Privacidade" sections={[
    ["Quais dados usamos", <ul key="a"><li>Moradores: nome, e-mail, condomínio, bloco, apartamento, senha (guardada apenas como hash Argon2id) e sessões abertas.</li><li>Visitantes: nome, um contato escolhido por você e, se o condomínio exigir, a placa do veículo.</li><li>Uso: liberações, reservas, avaliações, aceites e registros de segurança.</li></ul>],
    ["Para que usamos", <p key="b">Para identificar quem pode liberar ou usar cada vaga, evitar conflitos de horário, avisar sobre a utilização e proteger as contas. As bases legais aplicáveis são a execução do serviço solicitado por você, o legítimo interesse na segurança da garagem e o consentimento, no caso dos avisos por e-mail.</p>],
    ["Quem pode ver", <p key="c">O contato do visitante só pode ser consultado pelos moradores da unidade que liberou a vaga e pela administração autorizada do condomínio. Consultas da administração ficam registradas. Dados de um condomínio não ficam acessíveis a outro. Não vendemos dados nem usamos publicidade.</p>],
    ["Por quanto tempo", <p key="d">Nome, contato e placa de quem usou a vaga são removidos após o prazo definido por cada condomínio (90 dias, por padrão). Códigos expiram em 10 minutos. Registros de auditoria são guardados por 1 ano, por padrão. Ao excluir a conta, seus dados pessoais são removidos e o histórico de uso permanece sem identificação.</p>],
    ["Como protegemos", <p key="e">Conexão criptografada, contatos e placas cifrados antes de ir ao banco, links com códigos aleatórios que expiram, controle de acesso por perfil e registro de ações administrativas.</p>],
    ["Fornecedores", <p key="f">Usamos serviços de hospedagem, banco de dados e envio de e-mail, que tratam dados em nosso nome e podem mantê-los fora do Brasil. Ao abrir o WhatsApp, o Google ou o Outlook pelos botões do sistema, valem as políticas desses serviços.</p>],
    ["Cookies", <p key="g">Somente os necessários: sessão, verificação em andamento e suas preferências de tema, animação e visualização.</p>],
    ["Seus direitos", <p key="h">Você pode pedir acesso, correção, portabilidade, exclusão e informações, além de revogar consentimentos, pelo <Link className="link" href="/lgpd">canal de solicitações</Link>. Quem tem conta também pode baixar os dados e excluir a conta em Conta.</p>],
  ]} />;
}
