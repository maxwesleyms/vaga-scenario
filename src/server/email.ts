import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { DomainError } from "./errors";

export type Mail = { to: string; subject: string; heading: string; lines: string[]; code?: string; action?: { label: string; url: string } };

export const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const from = () => process.env.EMAIL_FROM ?? "Vaga Scenario <no-reply@onevolt.com.br>";

export function mailConfigured() {
  switch (process.env.EMAIL_TRANSPORT) {
    case "smtp": return Boolean(process.env.SMTP_HOST);
    case "resend": return Boolean(process.env.RESEND_API_KEY);
    case "file": return !process.env.VERCEL;
    default: return false;
  }
}
export function assertMail() {
  if (!mailConfigured()) throw new DomainError("O envio de e-mails ainda não foi configurado neste ambiente. Fale com o suporte.");
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function renderMail(m: Mail) {
  const text = ["VAGA SCENARIO", "", m.heading, "", ...m.lines, ...(m.code ? ["", `Código: ${m.code}`] : []),
    ...(m.action ? ["", `${m.action.label}: ${m.action.url}`] : [])].join("\n");
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#eef3f3;font-family:Arial,sans-serif;color:#1d2b2f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:480px;background:#fff;border-radius:16px;padding:32px">
<tr><td style="font-size:13px;letter-spacing:3px;color:#0b6f7a">VAGA SCENARIO</td></tr>
<tr><td style="font-size:22px;padding:16px 0 8px">${esc(m.heading)}</td></tr>
${m.lines.map((l) => `<tr><td style="font-size:15px;line-height:1.6;padding:4px 0">${esc(l)}</td></tr>`).join("")}
${m.code ? `<tr><td style="font-size:34px;letter-spacing:10px;padding:20px 0;font-weight:bold">${m.code}</td></tr>` : ""}
${m.action ? `<tr><td style="padding:20px 0"><a href="${esc(m.action.url)}" style="background:#0b6f7a;color:#fff;text-decoration:none;padding:14px 22px;border-radius:10px;display:inline-block">${esc(m.action.label)}</a></td></tr>` : ""}
</table></td></tr></table></body></html>`;
  return { text, html };
}

export async function sendMail(m: Mail) {
  assertMail();
  const { text, html } = renderMail(m);
  if (process.env.EMAIL_TRANSPORT === "file") {
    const dir = path.join(process.cwd(), ".mail");
    await mkdir(dir, { recursive: true });
    const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
    await writeFile(path.join(dir, name), JSON.stringify({ ...m, text }, null, 2));
    return;
  }
  if (process.env.EMAIL_TRANSPORT === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: from(), to: m.to, subject: m.subject, text, html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Resend respondeu ${res.status}`);
    return;
  }
  const port = Number(process.env.SMTP_PORT ?? 587);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 10_000, socketTimeout: 15_000,
  });
  await transport.sendMail({ from: from(), to: m.to, subject: m.subject, text, html });
}
