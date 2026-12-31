import "server-only";
import { redirect, unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import { DomainError } from "./errors";

export type ActionState = { ok?: boolean; message?: string; error?: string; fields?: Record<string, string>; at?: number };

/** Valida com Zod, executa e converte erros previstos em mensagens; os demais viram mensagem genérica. */
export async function run<S extends z.ZodType>(
  schema: S, form: FormData, fn: (data: z.output<S>) => Promise<{ message?: string; redirect?: string } | void>,
): Promise<ActionState> {
  let to: string | undefined;
  try {
    const parsed = schema.safeParse(Object.fromEntries([...form].filter(([k, v]) => typeof v === "string" && !k.startsWith("$"))));
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const i of parsed.error.issues) fields[String(i.path[0] ?? "")] ??= i.message;
      return { error: "Confira os campos destacados.", fields, at: Date.now() };
    }
    const out = await fn(parsed.data);
    to = out?.redirect;
    if (!to) return { ok: true, message: out?.message ?? "Tudo certo.", at: Date.now() };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof DomainError) return { error: e.message, fields: e.fields, at: Date.now() };
    console.error("ação falhou:", e);
    return { error: "Não foi possível concluir agora. Tente novamente em instantes.", at: Date.now() };
  }
  redirect(to);
}
