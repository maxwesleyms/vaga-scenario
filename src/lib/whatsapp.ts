import { formatDateTime } from "./time";

export type ShareInfo = { spot: string; condominium: string; location?: string; start: Date; end: Date; timeZone?: string; url: string };

/** Sem nome, telefone ou unidade do morador: apenas o necessário para usar a vaga. */
export function shareMessage(i: ShareInfo) {
  return [
    "*VAGAS ONEVOLT*", "", "Uma vaga foi disponibilizada para você!", "",
    `Vaga: ${i.spot}`, `Condomínio: ${i.condominium}`, ...(i.location ? [`Localização: ${i.location}`] : []), "",
    "Início:", formatDateTime(i.start, i.timeZone), "", "Término:", formatDateTime(i.end, i.timeZone), "",
    "Acesse o link para confirmar sua utilização.", "", i.url,
  ].join("\n");
}
/** Caminho até a vaga. O link mostra só o trajeto: não dá acesso à reserva. */
export const routeMessage = (i: Omit<ShareInfo, "location">) => [
  "*VAGAS ONEVOLT*", "", `Veja o caminho até a vaga ${i.spot}`, "", `Condomínio: ${i.condominium}`, `Início: ${formatDateTime(i.start, i.timeZone)}`, `Término: ${formatDateTime(i.end, i.timeZone)}`, "", i.url,
].join("\n");
export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
