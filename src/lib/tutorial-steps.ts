import type { Step } from "@/components/tutorial";

export const RESIDENT_STEPS: Step[] = [
  { target: "painel", title: "Painel principal", text: "Aqui você vê o que está acontecendo com suas vagas e reservas." },
  { target: "vagas", title: "Suas vagas", text: "Em Minhas vagas fica a vaga do seu apartamento. Só a administração pode alterar esse vínculo." },
  { target: "liberar", title: "Liberar uma vaga", text: "Quando não for usar a vaga, toque aqui para oferecê-la por um período." },
  { target: "liberar", title: "Escolha os horários", text: "Você informa data e hora de início e de término. O sistema confere as regras do condomínio." },
  { target: "liberar", title: "Compartilhe pelo WhatsApp", text: "Depois de liberar, um link exclusivo é criado. Envie para quem vai usar a vaga." },
  { target: "reservas", title: "Reservas", text: "Acompanhe quem confirmou e as vagas de vizinhos que você reservou." },
  { target: "historico", title: "Histórico", text: "Liberações encerradas e canceladas ficam guardadas aqui." },
  { target: "avaliacoes", title: "Avaliações", text: "Após o término, veja as notas recebidas e avalie a experiência." },
];
export const VISITOR_STEPS: Step[] = [
  { target: "vaga", title: "Informações da vaga", text: "Confira o número, o condomínio e onde a vaga fica." },
  { target: "confirmar", title: "Cadastro rápido", text: "Informe só seu nome e um contato. Não é preciso criar conta." },
  { target: "regras", title: "Confirmação", text: "Leia as regras, marque o aceite e confirme. Você receberá um comprovante." },
  { title: "Calendário", text: "Na página da reserva, adicione o horário ao Google, Outlook ou ao calendário do aparelho." },
  { target: "horarios", title: "Horários", text: "A vaga é sua apenas entre o início e o término indicados aqui." },
  { title: "Encerramento", text: "No horário de término a liberação acaba. O evento do calendário inclui um lembrete." },
  { title: "Avaliação", text: "Depois do uso, conte como foi. Leva poucos segundos e é opcional." },
];
export const ADMIN_STEPS: Step[] = [
  { target: "painel", title: "Indicadores", text: "Um resumo do que acontece nos condomínios que você administra." },
  { target: "menu", title: "Seções", text: "Cadastre blocos, apartamentos e vagas, e depois autorize os moradores." },
  { target: "pendencias", title: "Pendências", text: "Pedidos de moradores aguardando sua resposta. Confira também as vagas que eles escolheram." },
];
