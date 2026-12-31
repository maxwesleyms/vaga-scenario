import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { markReadAction } from "@/actions/app";
import { ActionForm, Submit } from "@/components/form";
import { Empty, PageHead } from "@/components/ui";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { formatDateTime } from "@/lib/time";
import { reservationToken } from "@/server/crypto";
import { requireUser } from "@/server/session";

export const metadata = { title: "Notificações" };
export default async function Page() {
  const a = await requireUser();
  const rows = await db.select().from(notifications).where(eq(notifications.userId, a.user.id)).orderBy(desc(notifications.createdAt)).limit(100);
  return (
    <div className="mx-auto max-w-3xl"><PageHead title="Notificações" action={rows.some((r) => !r.readAt) && <ActionForm action={markReadAction} className="" quiet><Submit className="btn btn-quiet btn-sm">Marcar todas como lidas</Submit></ActionForm>} />
      {rows.length ? <ul className="divide-y divide-line">{rows.map((n) => <li key={n.id}><Link href={n.reservationId ? `/r/${reservationToken(n.reservationId)}` : n.href || "/app"} className="flex gap-3 py-4 no-underline hover:bg-sunken"><span aria-hidden className={`mt-2 size-2 shrink-0 rounded-full ${n.readAt ? "" : "bg-brand"}`} /><span><span className={n.readAt ? "" : "font-semibold"}>{n.title}{!n.readAt && <span className="sr-only"> (não lida)</span>}</span>{n.body && <span className="block text-muted">{n.body}</span>}<span className="block text-sm text-muted">{formatDateTime(n.createdAt)}</span></span></Link></li>)}</ul> : <Empty title="Nenhuma notificação" />}</div>
  );
}
