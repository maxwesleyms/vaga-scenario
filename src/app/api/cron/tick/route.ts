import { getDb } from "@/db";
import { safeEqual } from "@/server/crypto";
import { tick } from "@/server/scheduler";

export const maxDuration = 60;
/** Chamado pelo agendador com "Authorization: Bearer CRON_SECRET". */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return Response.json({ erro: "não autorizado" }, { status: 401 });
  try { return Response.json({ ok: true, ...(await tick(getDb())) }); } catch (e) {
    console.error("rotina programada:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
export const POST = GET;
