import Link from "next/link";
import { finishTutorialAction } from "@/actions/app";
import { Tutorial } from "@/components/tutorial";
import { Notice, PageHead, Stat } from "@/components/ui";
import { ADMIN_STEPS } from "@/lib/tutorial-steps";
import { dashboard } from "@/server/admin-queries";
import { tutorialDone } from "@/server/queries";
import { requireAdmin } from "@/server/session";

export const metadata = { title: "Administração" };
export default async function Page() {
  const a = await requireAdmin();
  const [d, done] = await Promise.all([dashboard(a), tutorialDone(a.user.id, "admin")]);
  const use = d.total ? Math.round(((d.available + d.reserved) / d.total) * 100) : 0;
  return (
    <><PageHead title="Visão geral" action={<Tutorial profile="admin" steps={ADMIN_STEPS} done={done} onFinish={finishTutorialAction} />} />
      {d.condos === 0 && <Notice>Comece cadastrando o primeiro condomínio em <Link className="link" href="/admin/condominios">Condomínios</Link>.</Notice>}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-tour="painel">
        <Stat label="Condomínios" value={d.condos} /><Stat label="Moradores autorizados" value={d.residents} /><Stat label="Vagas cadastradas" value={d.total} /><Stat label="Disponíveis agora" value={d.available} />
        <Stat label="Vagas reservadas" value={d.reserved} /><Stat label="Utilizações concluídas" value={d.completed} /><Stat label={`Nota média (${d.rate.count})`} value={d.rate.avg?.toFixed(1).replace(".", ",") ?? "–"} /><Stat label="Vagas em circulação" value={`${use}%`} />
      </dl>
      <p className="mt-2 text-sm text-muted">Em circulação: vagas disponíveis agora ou com reserva aberta, sobre o total cadastrado.</p>
      <section className="card mt-6" data-tour="pendencias"><h2>Pendências</h2><ul className="mt-2 divide-y divide-line">
        <li className="flex min-h-12 items-center justify-between gap-3"><span>Moradores aguardando autorização: {d.pendingMembers}</span>{d.pendingMembers > 0 && <Link className="link" href="/admin/usuarios">Responder</Link>}</li>
        <li className="flex min-h-12 items-center justify-between gap-3"><span>Pedidos de vínculo com vaga: {d.pendingClaims}</span>{d.pendingClaims > 0 && <Link className="link" href="/admin/vagas">Responder</Link>}</li>
      </ul></section></>
  );
}
