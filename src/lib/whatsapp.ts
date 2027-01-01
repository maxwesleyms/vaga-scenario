import { formatDateTime } from "./time";

export type ShareInfo = { spot: string; condominium: string; location?: string; start: Date; end: Date; timeZone?: string; url: string };

/** Sem nome, telefone ou unidade do morador: apenas o necessário para usar a vaga. */
export function shareMessage(i: ShareInfo) {
  return [
    "*VAGA SCENARIO*", "", "Uma vaga foi disponibilizada para você!", "",
    `Vaga: ${i.spot}`, `Condomínio: ${i.condominium}`, ...(i.location ? [`Localização: ${i.location}`] : []), "",
    "Início:", formatDateTime(i.start, i.timeZone), "", "Término:", formatDateTime(i.end, i.timeZone), "",
    "Acesse o link para confirmar sua utilização.", "", i.url,
  ].join("\n");
}
export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
