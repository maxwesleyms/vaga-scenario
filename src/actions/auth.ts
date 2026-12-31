"use server";
import { z } from "zod";
import { db } from "@/db";
import * as v from "@/lib/validation";
import { type ActionState, run } from "@/server/action";
import * as auth from "@/server/auth";
import { DomainError } from "@/server/errors";
import { rateLimit } from "@/server/rate-limit";
import { clearFlow, clearSession, clientIp, getCurrent, getFlow, openSession, setFlow } from "@/server/session";

type S = Promise<ActionState>;
const limitIp = async (scope: string, max: number) => rateLimit(db, `${scope}-ip`, await clientIp(), max, 3600);

const safeNext = (n?: string) => (n && /^\/(app|admin|v\/)[\w\-/?=]*$/.test(n) ? n : "/app");

export async function loginAction(_: ActionState, form: FormData): S {
  return run(z.object({ email: v.email, password: z.string().min(1, "Informe a senha").max(128), trusted: v.checkbox, next: z.string().max(200).optional() }), form, async (d) => {
    const user = await auth.login(db, d.email, d.password, await clientIp());
    await openSession(user.id, d.trusted);
    return { redirect: safeNext(d.next) };
  });
}

export async function logoutAction(): Promise<void> {
  const cur = await getCurrent();
  if (cur) await auth.revokeSessions(db, cur.user.id, { only: cur.sessionId });
  await clearSession();
  const { redirect } = await import("next/navigation");
  redirect("/entrar");
}

const signup = z.object({
  name: v.name, email: v.email, condominiumId: v.uuid, blockId: v.uuid, apartment: v.shortText("o apartamento", 20),
  password: v.password, confirm: z.string(), accept: v.accepted("É preciso aceitar para continuar"),
}).refine((d) => d.password === d.confirm, { path: ["confirm"], error: "As senhas não são iguais" });

export async function signupAction(_: ActionState, form: FormData): S {
  return run(signup, form, async (d) => {
    await limitIp("cadastro", 10);
    await setFlow(await auth.startSignup(db, d));
    return { redirect: "/verificar" };
  });
}

export async function verifySignupAction(_: ActionState, form: FormData): S {
  return run(z.object({ code: v.code }), form, async (d) => {
    await limitIp("verificar", 40);
    const user = await auth.finishSignup(db, await getFlow(), d.code);
    await clearFlow();
    await openSession(user.id, false);
    return { redirect: "/app" };
  });
}

export async function startResetAction(_: ActionState, form: FormData): S {
  return run(z.object({ email: v.email }), form, async (d) => {
    await limitIp("recuperar", 10);
    await setFlow(await auth.startReset(db, d.email));
    return { redirect: "/redefinir" };
  });
}

export async function finishResetAction(_: ActionState, form: FormData): S {
  return run(z.object({ code: v.code }).and(v.newPassword), form, async (d) => {
    await limitIp("verificar", 40);
    await auth.finishReset(db, await getFlow(), d.code, d.password);
    await clearFlow();
    return { redirect: "/entrar?ok=senha" };
  });
}

export async function firstAccessAction(_: ActionState, form: FormData): S {
  return run(z.object({ email: v.email }), form, async (d) => {
    await limitIp("primeiro-acesso", 10);
    await auth.firstAccess(db, d.email);
    return { message: "Se houver um convite para este e-mail, o link de ativação chegará em instantes." };
  });
}

export async function startInviteAction(_: ActionState, form: FormData): S {
  return run(z.object({ token: z.string().max(100) }), form, async (d) => {
    await limitIp("convite", 20);
    await setFlow(await auth.startInvite(db, d.token));
    return { message: "Código enviado para o seu e-mail." };
  });
}

export async function finishInviteAction(_: ActionState, form: FormData): S {
  return run(z.object({ token: z.string().max(100), code: v.code, name: v.name, accept: v.accepted("É preciso aceitar para continuar") }).and(v.newPassword), form, async (d) => {
    await limitIp("verificar", 40);
    const user = await auth.finishInvite(db, await getFlow(), d.token, d.code, d.name, d.password);
    await clearFlow();
    await openSession(user.id, false);
    const { loadAccess, canAnywhere } = await import("@/server/access");
    const access = await loadAccess(db, user.id);
    if (!access) throw new DomainError("Conta indisponível.");
    return { redirect: canAnywhere(access, "admin.acessar") ? "/admin" : "/app" };
  });
}
