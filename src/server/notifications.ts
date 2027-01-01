import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { type Conn, type Db } from "@/db";
import { notifications, reservations, users } from "@/db/schema";
import { decrypt, reservationToken } from "./crypto";
import { appUrl, mailConfigured, sendMail } from "./email";

type Content = { type: string; title: string; body?: string; dedupeKey: string };

export async function notifyUser(db: Conn, userId: string, n: Content & { href: string }) {
  const [u] = await db.select({ on: users.emailNotifications }).from(users).where(and(eq(users.id, userId), eq(users.status, "active")));
  if (!u) return;
  await db.insert(notifications)
    .values({ ...n, body: n.body ?? "", userId, emailState: u.on ? "pending" : "none" }).onConflictDoNothing();
}

/** Quem utiliza a vaga: visitante sem conta (via página da reserva) e, se houver, a conta do morador. */
export async function notifyGuest(db: Conn, reservationId: string, n: Content) {
  const [r] = await db.select().from(reservations).where(eq(reservations.id, reservationId));
  if (!r) return;
  // O link do visitante contém token: é derivado no envio e nunca gravado.
  await db.insert(notifications).values({
    ...n, body: n.body ?? "", reservationId, userId: r.userId, emailState: r.emailOptIn && r.contactKind === "email" ? "pending" : "none",
  }).onConflictDoNothing();
}

/** Fila persistente de e-mails: SKIP LOCKED permite execuções concorrentes sem envio em dobro. */
export async function dispatchEmails(db: Db, limit = 20) {
  if (!mailConfigured()) return 0;
  let sent = 0;
  for (let i = 0; i < limit; i++) {
    const done = await db.transaction(async (tx) => {
      const [n] = await tx.select().from(notifications)
        .where(and(eq(notifications.emailState, "pending"), lt(notifications.emailAttempts, 5)))
        .orderBy(notifications.emailAttempts, notifications.createdAt).limit(1).for("update", { skipLocked: true });
      if (!n) return "vazio";
      let to: string | null = null;
      let url = appUrl() + n.href;
      if (n.reservationId) {
        const [r] = await tx.select().from(reservations).where(eq(reservations.id, n.reservationId));
        to = r?.contactKind === "email" ? decrypt(r.guestContact) : null;
        url = `${appUrl()}/r/${reservationToken(n.reservationId)}`;
      } else if (n.userId) {
        const [u] = await tx.select().from(users).where(eq(users.id, n.userId));
        to = u?.emailNotifications && u.status === "active" ? u.email : null;
      }
      if (!to) {
        await tx.update(notifications).set({ emailState: "none" }).where(eq(notifications.id, n.id));
        return "ignorado";
      }
      try {
        await sendMail({
          to, subject: `Vaga Scenario: ${n.title}`, heading: n.title,
          lines: [n.body, "Você recebe este aviso porque autorizou notificações por e-mail."].filter(Boolean),
          action: { label: "Abrir no Vaga Scenario", url },
        });
        await tx.update(notifications).set({ emailState: "sent" }).where(eq(notifications.id, n.id));
        return "enviado";
      } catch (e) {
        const attempts = n.emailAttempts + 1;
        await tx.update(notifications).set({ emailAttempts: attempts, emailState: attempts >= 5 ? "failed" : "pending" }).where(eq(notifications.id, n.id));
        console.error("e-mail de notificação falhou:", e instanceof Error ? e.message : e);
        return "falhou";
      }
    });
    if (done === "vazio" || done === "falhou") break;
    if (done === "enviado") sent++;
  }
  return sent;
}

export async function markRead(db: Conn, userId: string, ids?: string[]) {
  await db.update(notifications).set({ readAt: sql`now()` }).where(
    and(eq(notifications.userId, userId), sql`${notifications.readAt} is null`, ids ? inArray(notifications.id, ids) : undefined),
  );
}
