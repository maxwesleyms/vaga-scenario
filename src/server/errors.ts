/** Erro previsto: a mensagem é segura para exibir ao usuário. */
export class DomainError extends Error {
  constructor(message: string, public fields?: Record<string, string>) {
    super(message);
  }
}
export class ForbiddenError extends DomainError {
  constructor() {
    super("Você não tem permissão para esta ação.");
  }
}

/** Código e restrição do erro do PostgreSQL, mesmo encapsulado pelo Drizzle. */
export function pgError(e: unknown): { code?: string; constraint?: string } {
  let cur = e as { code?: string; constraint?: string; cause?: unknown } | undefined;
  for (let i = 0; cur && i < 4; i++) {
    if (typeof cur.code === "string" && /^[0-9A-Z]{5}$/.test(cur.code)) return cur;
    cur = cur.cause as typeof cur;
  }
  return {};
}
