export type SpotStatus = "available" | "busy" | "upcoming" | "reserved" | "inactive";

export const STATUS: Record<SpotStatus, { label: string; hint: string }> = {
  available: { label: "Disponível", hint: "Liberada agora e sem reserva" },
  busy: { label: "Ocupada ou indisponível", hint: "Em uso ou não liberada" },
  upcoming: { label: "Liberação futura", hint: "Será liberada em breve" },
  reserved: { label: "Reservada", hint: "Já tem utilização marcada" },
  inactive: { label: "Inativa", hint: "Fora de operação" },
};

type Period = { startsAt: Date; endsAt: Date };
/** Estado da vaga em um instante, a partir das liberações ativas e reservas pendentes/confirmadas. */
export function spotStatus(active: boolean, rel: (Period & { id: string })[], res: (Period & { releaseId: string })[], now: Date): SpotStatus {
  if (!active) return "inactive";
  const covers = (p: Period) => p.startsAt <= now && p.endsAt > now;
  if (res.some(covers)) return "busy";
  const taken = new Set(res.filter((r) => r.endsAt > now).map((r) => r.releaseId));
  if (rel.some((r) => covers(r) && !taken.has(r.id))) return "available";
  if (taken.size) return "reserved";
  if (rel.some((r) => r.startsAt > now)) return "upcoming";
  return "busy";
}

export const RESERVATION_STATUS = {
  pending: "Aguardando aprovação", confirmed: "Confirmada", rejected: "Não aprovada", cancelled: "Cancelada", completed: "Concluída",
} as const;
