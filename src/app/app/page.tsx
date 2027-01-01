import { KeyRound } from "lucide-react";
import Link from "next/link";
import { finishTutorialAction } from "@/actions/app";
import { GarageMap } from "@/components/garage-map";
import { ReleaseItem } from "@/components/items";
import { Tutorial } from "@/components/tutorial";
import { Empty, Notice, PageHead } from "@/components/ui";
import { RESIDENT_STEPS } from "@/lib/tutorial-steps";
import { canAnywhere } from "@/server/access";
import { garageMap, myCondominiums, myReleases, myUnits, pendingRatings, sharedSpots, tutorialDone } from "@/server/queries";
import { db } from "@/db";
import { choiceLater, requireUser } from "@/server/session";
import { pendingChoices } from "@/server/spot-choice";
import { redirect } from "next/navigation";

const list = (l: string[]) => new Intl.ListFormat("pt-BR").format(l);
export const metadata = { title: "Início" };
export default async function Page({ searchParams }: PageProps<"/app">) {
  const a = await requireUser(), q = await searchParams, id = a.user.id;
  // Primeiro acesso: antes do painel, o morador aponta a vaga do apartamento.
  const choose = (await pendingChoices(db, id)).length > 0;
  if (choose && !(await choiceLater())) redirect("/app/minha-vaga");
  const [condos, units, open, ratings, done, shared] = await Promise.all([myCondominiums(a), myUnits(id), myReleases(id, true), pendingRatings(id), tutorialDone(id, "morador"), sharedSpots(id)]);
  const condo = condos.find((c) => c.id === q.condominio) ?? condos[0];
  const map = condo ? await garageMap(condo.id, id) : [];
  const mates = [...new Set(shared.flatMap((m) => m.mates))];
  const waiting = units.filter((u) => u.status === "pending");
  const canRelease = canAnywhere(a, "liberacoes.criar");
  const ask = open.filter((o) => o.reservation?.status === "pending");
  return (
    <div data-tour="painel">
      <PageHead title={`Olá, ${a.user.name.split(" ")[0]}`} action={<div className="flex flex-wrap gap-3">{canRelease && <Tutorial profile="morador" steps={RESIDENT_STEPS} done={done || choose || q.vaga === "ok"} onFinish={finishTutorialAction} />}{canRelease && <Link href="/app/vagas/liberar" className="btn btn-primary" data-tour="liberar"><KeyRound size={18} aria-hidden />Liberar vaga</Link>}</div>}>{shared.length > 0 && `${shared.length > 1 ? "Suas vagas" : "Sua vaga"}: ${list(shared.map((m) => m.spot.identifier))}.${mates.length ? ` Também de ${list(mates)}, do seu apartamento.` : ""}`}</PageHead>
      {q.negado && <Notice tone="bad">Você não tem permissão para abrir aquela página.</Notice>}
      {q.vaga === "ok" && !choose && <Notice>Pronto, sua escolha está ligada ao seu apartamento. Para mudar, fale com a administração.</Notice>}
      {choose && <Notice>Falta indicar a vaga do seu apartamento. <Link className="link" href="/app/minha-vaga">Escolher no mapa</Link></Notice>}
      {waiting.length > 0 && <Notice>Seu vínculo com {waiting.map((w) => `${w.block}, apto ${w.number} (${w.condominium})`).join("; ")} aguarda autorização da administração.</Notice>}
      {ask.length > 0 && <Notice>Há {ask.length === 1 ? "um pedido" : `${ask.length} pedidos`} de utilização esperando sua resposta. <Link className="link" href={`/app/liberacoes/${ask[0]!.release.id}`}>Responder</Link></Notice>}
      {ratings.some((r) => r.state === "open") && <Notice>Uma utilização terminou. <Link className="link" href="/app/avaliacoes">Avaliar a experiência</Link></Notice>}
      {!condo ? <Empty title={waiting.length ? "Quase lá" : "Você ainda não participa de um condomínio"}>{waiting.length ? "Avisaremos por aqui quando seu acesso for autorizado." : canAnywhere(a, "admin.acessar") ? <Link className="link" href="/admin">Abrir o painel administrativo</Link> : <Link className="link" href="/app/conta/unidade">Pedir vínculo com uma unidade</Link>}</Empty> : (
        <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
          <section className="card">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><h2>Garagem agora</h2>
              {condos.length > 1 ? <nav aria-label="Condomínio" className="flex flex-wrap gap-3">{condos.map((c) => <Link key={c.id} href={`/app?condominio=${c.id}`} aria-current={c.id === condo.id ? "true" : undefined} className={`inline-flex min-h-11 items-center ${c.id === condo.id ? "font-medium" : "link"}`}>{c.name}</Link>)}</nav> : <p className="text-muted">{condo.name}</p>}</div>
            {map.length ? <GarageMap spots={map} /> : <Empty title="Nenhuma vaga cadastrada ainda">A administração ainda não cadastrou as vagas deste condomínio.</Empty>}
          </section>
          <section><h2 className="mb-3">Liberações abertas</h2>
            {open.length ? <ul className="grid gap-3">{open.map((o) => <ReleaseItem key={o.release.id} row={o} />)}</ul> : <Empty title="Nenhuma vaga liberada">{canRelease && "Quando você liberar uma vaga, ela aparece aqui."}</Empty>}
            <p className="mt-4 flex gap-6"><Link className="link inline-flex min-h-11 items-center" href="/app/historico" data-tour="historico">Ver histórico</Link><Link className="link inline-flex min-h-11 items-center" href="/app/avaliacoes" data-tour="avaliacoes">Ver avaliações</Link></p>
          </section>
        </div>
      )}
    </div>
  );
}
