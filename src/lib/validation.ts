import { z } from "zod";

const text = (min: number, max: number, msg: string) => z.string().trim().min(min, msg).max(max, `Use até ${max} caracteres`);
export const uuid = z.uuid("Selecione uma opção");
export const optionalUuid = z.union([z.uuid(), z.literal("")]).optional().transform((v) => v || null);
export const name = text(2, 100, "Informe o nome completo");
export const email = z.string().trim().toLowerCase().pipe(z.email("E-mail inválido").max(200));
export const code = z.string().trim().regex(/^\d{6}$/, "Digite os 6 números");
export const checkbox = z.string().optional().transform((v) => v === "on" || v === "true");
export const accepted = (msg: string) => z.literal("on", { error: msg });
export const notes = z.string().trim().max(500, "Use até 500 caracteres").default("");
export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido");
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");
export const shortText = (label: string, max = 80) => text(1, max, `Informe ${label}`);

const COMMON = ["123456", "senha", "password", "qwerty", "abc123", "111111"];
export const password = z.string().min(10, "Use pelo menos 10 caracteres").max(128, "Use até 128 caracteres")
  .refine((p) => !COMMON.some((c) => p.toLowerCase().startsWith(c) && p.length < 14), "Escolha uma senha menos previsível")
  .refine((p) => new Set(p).size >= 5, "Escolha uma senha menos previsível");
export const newPassword = z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ["confirm"], error: "As senhas não são iguais" });

export type Contact = { kind: "email" | "phone"; value: string };
export function parseContact(raw: string): Contact | null {
  const v = raw.trim();
  if (v.includes("@")) {
    const r = email.safeParse(v);
    return r.success ? { kind: "email", value: r.data } : null;
  }
  const d = v.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  return /^[1-9]\d(9\d{8}|[2-5]\d{7})$/.test(d) ? { kind: "phone", value: `+55${d}` } : null;
}
export const contact = z.string().transform((v, ctx) => {
  const c = parseContact(v);
  if (!c) { ctx.addIssue({ code: "custom", message: "Informe um WhatsApp com DDD ou um e-mail válido" }); return z.NEVER; }
  return c;
});
export const plate = z.string().trim().toUpperCase().transform((v) => v.replace(/[^A-Z0-9]/g, ""))
  .pipe(z.string().regex(/^([A-Z]{3}\d[A-Z0-9]\d{2})?$/, "Placa inválida")).optional();
