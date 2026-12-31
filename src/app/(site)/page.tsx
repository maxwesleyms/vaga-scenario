import Link from "next/link";
import { GarageMap } from "@/components/garage-map";
import { PLAN_SPOTS } from "@/lib/plan";
import type { SpotStatus } from "@/lib/status";
import { getCurrent } from "@/server/session";

/** Estados fictícios e fixos: a página pública nunca mostra a ocupação real. */
const DEMO: Record<number, SpotStatus> = { 0: "available", 3: "reserved", 6: "upcoming", 9: "available", 13: "inactive" };
const spots = PLAN_SPOTS.map((s, i) => ({ id: s.identifier, identifier: s.identifier, plan: s.plan, status: DEMO[(i * 5) % 17] ?? ("busy" as const) }));

export default async function Home() {
  const user = process.env.DATABASE_URL ? await getCurrent() : null;
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-x-8 px-4 sm:px-6 lg:grid-cols-[5fr_7fr]">
        <div className="pt-6 lg:pt-0">
          <h1 className="text-[clamp(2.4rem,1.6rem+3.6vw,4.2rem)] leading-[1.02]">Sua vaga parada pode receber alguém hoje</h1>
          <p className="mt-5 max-w-[38ch] text-lg text-muted">Libere a vaga pelo tempo que quiser e envie o link pelo WhatsApp. Quem recebe confirma em um minuto, sem criar conta.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            {user ? <Link href="/app" className="btn btn-primary">Abrir meu painel</Link> : <><Link href="/entrar" className="btn btn-primary">Entrar</Link><Link href="/cadastro" className="btn btn-quiet">Criar conta de morador</Link></>}
          </div>
        </div>
        <figure className="-mx-4 mt-4 sm:mx-0 lg:mt-0">
          <GarageMap spots={spots} details={false} tall className="h-[52dvh] min-h-[340px] lg:h-[72dvh]" />
          <figcaption className="px-4 text-sm text-muted">Demonstração sobre a planta do térreo. As situações são fictícias.</figcaption>
        </figure>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <ol className="grid gap-10 md:grid-cols-3">
          {[["Libere", "Escolha a vaga, o início e o término. O sistema confere as regras do condomínio e impede períodos repetidos."],
            ["Compartilhe", "Envie o link pronto pelo WhatsApp ou ofereça aos vizinhos. Você pode trocar ou cancelar o link quando quiser."],
            ["Acompanhe", "Quem vai usar confirma, salva no calendário e recebe o aviso de término. No fim, os dois podem avaliar."]].map(([t, d], i) => (
            <li key={t} className="border-t border-line pt-4"><span className="font-display text-4xl font-light text-brand" aria-hidden>{i + 1}</span><h2 className="mt-2">{t}</h2><p className="mt-2 text-muted">{d}</p></li>
          ))}
        </ol>
      </section>
    </>
  );
}
