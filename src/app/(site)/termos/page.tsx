import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Termos de Uso" };
export default function Page() {
  return <LegalPage title="Termos de Uso" sections={[
    ["O serviço", <p key="a">O Vaga Scenario organiza o empréstimo temporário de vagas entre moradores e visitantes. Ele não administra a garagem, não controla portões e não substitui a convenção ou o regimento do condomínio.</p>],
    ["Quem libera a vaga", <p key="b">Deve ter direito de uso sobre ela, informar horários corretos e compartilhar o link apenas com quem conhece. O link permite que o portador confirme a utilização.</p>],
    ["Quem utiliza a vaga", <p key="c">Deve respeitar o período autorizado, a sinalização e as regras do condomínio exibidas antes da confirmação, e retirar o veículo até o horário de término.</p>],
    ["Conta e segurança", <p key="d">Mantenha sua senha em sigilo e avise a administração em caso de uso indevido. Contas que descumpram estes termos podem ser suspensas.</p>],
    ["Responsabilidades", <p key="e">Danos, furtos ou ocorrências na garagem são tratados entre os envolvidos e o condomínio, conforme a lei e o regimento. O serviço pode passar por manutenção ou indisponibilidade.</p>],
    ["Mudanças", <p key="f">Alterações relevantes nestes termos serão informadas antes de entrarem em vigor.</p>],
  ]} />;
}
