import { reportPeriod } from "@/lib/period";
import { canAnywhere } from "@/server/access";
import { report } from "@/server/admin-queries";
import { getCurrent } from "@/server/session";

// Impede que planilhas interpretem um nome cadastrado como fórmula.
const cell = (v: string | number) => `"${String(v).replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
export async function GET(req: Request) {
  const a = await getCurrent();
  if (!a || !canAnywhere(a, "relatorios.ver")) return new Response("Não autorizado", { status: 403 });
  const q = new URL(req.url).searchParams, p = reportPeriod(q.get("de"), q.get("ate"));
  const rows = await report(a, p.from, p.to);
  const csv = [["Condomínio", "Vaga", "Reservas", "Concluídas", "Canceladas", "Horas utilizadas", "Nota média"], ...rows.map((r) => [r.condo, r.spot, r.total, r.completed, r.cancelled, r.hours.toFixed(1).replace(".", ","), r.rating?.toFixed(1).replace(".", ",") ?? ""])].map((l) => l.map(cell).join(";")).join("\r\n");
  return new Response("\uFEFF" + csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="relatorio-${p.fromDay}-${p.toDay}.csv"` } });
}
