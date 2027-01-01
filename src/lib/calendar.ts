/** Geração de eventos: .ics (RFC 5545) e links de criação do Google e do Outlook. */
export type CalendarEvent = {
  uid: string; start: Date; end: Date; updated: Date; spot: string; condominium: string; location: string; url: string; cancelled?: boolean;
};

export const EVENT_TITLE = "VAGAS ONEVOLT - Utilização de vaga";
const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** Linhas de no máximo 75 octetos, sem partir caracteres UTF-8. */
function fold(line: string) {
  const out: string[] = [];
  let cur = "", size = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (size + n > (out.length ? 74 : 75)) { out.push(cur); cur = ""; size = 0; }
    cur += ch; size += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const description = (e: CalendarEvent) =>
  `Vaga: ${e.spot}\nCondomínio: ${e.condominium}\nLocalização: ${e.location}\n\nConsulte sua reserva: ${e.url}`;

export function buildIcs(e: CalendarEvent) {
  // Instantes em UTC: inequívocos mesmo se as regras de fuso do Brasil mudarem.
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ONEVOLT//Vagas OneVolt//PT-BR", "CALSCALE:GREGORIAN",
    `METHOD:${e.cancelled ? "CANCEL" : "PUBLISH"}`, "X-WR-TIMEZONE:America/Sao_Paulo",
    // Domínio antigo mantido de propósito: o UID identifica eventos já salvos; mudá-lo duplicaria o evento na agenda.
    "BEGIN:VEVENT", `UID:${e.uid}@vagascenario.onevolt.com.br`, `DTSTAMP:${stamp(e.updated)}`, `SEQUENCE:${e.cancelled ? 1 : 0}`,
    `DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end)}`, `SUMMARY:${esc(EVENT_TITLE)}`, `DESCRIPTION:${esc(description(e))}`,
    `LOCATION:${esc(`${e.condominium} - Vaga ${e.spot}`)}`, `URL:${e.url}`, `STATUS:${e.cancelled ? "CANCELLED" : "CONFIRMED"}`, "TRANSP:TRANSPARENT",
    ...(e.cancelled ? [] : [
      "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT1H", `DESCRIPTION:${esc(`Sua utilização da vaga ${e.spot} começa em 1 hora.`)}`, "END:VALARM",
      "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER;RELATED=END:PT0S", `DESCRIPTION:${esc(`A liberação da vaga ${e.spot} foi encerrada.`)}`, "END:VALARM",
    ]),
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function googleCalendarUrl(e: CalendarEvent) {
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE", text: EVENT_TITLE, dates: `${stamp(e.start)}/${stamp(e.end)}`, ctz: "America/Sao_Paulo",
    details: description(e), location: `${e.condominium} - Vaga ${e.spot}`,
  })}`;
}
export function outlookCalendarUrl(e: CalendarEvent) {
  // O Outlook não decodifica "+" como espaço.
  return `https://outlook.live.com/calendar/0/deeplink/compose?${new URLSearchParams({
    path: "/calendar/action/compose", rru: "addevent", subject: EVENT_TITLE, startdt: e.start.toISOString(), enddt: e.end.toISOString(),
    body: description(e), location: `${e.condominium} - Vaga ${e.spot}`,
  }).toString().replace(/\+/g, "%20")}`;
}
