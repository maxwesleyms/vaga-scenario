import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import type { Permission } from "@/lib/permissions";
import { type Access, canAnywhere, loadAccess } from "./access";
import { createSession, findSession } from "./auth";
import { ForbiddenError } from "./errors";

const secure = () => process.env.NODE_ENV === "production" && !process.env.APP_URL?.startsWith("http://localhost");
const name = (n: string) => (secure() ? `__Host-${n}` : n);
const base = () => ({ httpOnly: true, secure: secure(), sameSite: "lax" as const, path: "/" });

export type Current = Access & { sessionId: string };

export const getCurrent = cache(async (): Promise<Current | null> => {
  const token = (await cookies()).get(name("vc_session"))?.value;
  if (!token) return null;
  const s = await findSession(db, token);
  const access = s && (await loadAccess(db, s.userId));
  return access ? { ...access, sessionId: s.id } : null;
});

export async function requireUser() {
  return (await getCurrent()) ?? redirect("/entrar");
}
/** Páginas administrativas: exige acesso ao painel e à permissão da página. */
export async function requireAdmin(p: Permission = "admin.acessar") {
  const a = await requireUser();
  if (!canAnywhere(a, "admin.acessar") || !canAnywhere(a, p)) redirect("/app?negado=1");
  return a;
}
/** Para Server Actions: lança erro em vez de redirecionar. */
export async function actionUser() {
  const a = await getCurrent();
  if (!a) throw new ForbiddenError();
  return a;
}

function describeDevice(ua: string) {
  const os = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Dispositivo";
  const b = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "navegador";
  return `${b} em ${os}`;
}

export async function openSession(userId: string, trusted: boolean) {
  const s = await createSession(db, userId, trusted, describeDevice((await headers()).get("user-agent") ?? ""));
  (await cookies()).set(name("vc_session"), s.token, { ...base(), ...(trusted ? { expires: s.expiresAt } : {}) });
}
export async function clearSession() {
  (await cookies()).delete({ name: name("vc_session"), ...base() });
}

/** Identificador do desafio de verificação em andamento (não é segredo de autenticação). */
export async function setFlow(id: string) {
  (await cookies()).set(name("vc_flow"), id, { ...base(), maxAge: 15 * 60 });
}
export async function getFlow() {
  const v = (await cookies()).get(name("vc_flow"))?.value;
  return v && /^[0-9a-f-]{36}$/.test(v) ? v : undefined;
}
export async function clearFlow() {
  (await cookies()).delete({ name: name("vc_flow"), ...base() });
}

/** "Escolher depois": não insiste na escolha da vaga pelas próximas 12 horas. */
export async function setChoiceLater() {
  (await cookies()).set(name("vc_escolha"), "depois", { ...base(), maxAge: 12 * 3600 });
}
export async function clearChoiceLater() {
  (await cookies()).delete({ name: name("vc_escolha"), ...base() });
}
export const choiceLater = async () => (await cookies()).get(name("vc_escolha"))?.value === "depois";

export async function clientIp() {
  const h = await headers();
  // Na Vercel, x-real-ip é definido pela borda e não pode ser forjado pelo cliente.
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "local";
}
