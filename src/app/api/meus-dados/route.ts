import { db } from "@/db";
import { exportUserData } from "@/server/admin";
import { audit } from "@/server/audit";
import { getCurrent } from "@/server/session";

export async function GET() {
  const a = await getCurrent();
  if (!a) return new Response("Não autorizado", { status: 401 });
  await audit(db, { actorId: a.user.id, action: "exportar_dados", resource: "usuario", resourceId: a.user.id });
  return new Response(JSON.stringify(await exportUserData(db, a.user.id), null, 2), { headers: { "content-type": "application/json; charset=utf-8", "content-disposition": 'attachment; filename="meus-dados.json"' } });
}
