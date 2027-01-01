import Link from "next/link";
import { Empty, PageHead, StatusBadge } from "@/components/ui";
import { db } from "@/db";
import { formatPeriod } from "@/lib/time";
import { garageMap, sharedSpots } from "@/server/queries";
import { requireUser } from "@/server/session";
import { pendingChoices } from "@/server/spot-choice";

const names = (l: string[]) => new Intl.ListFormat("pt-BR").format(l);
export const metadata = { title: "Minhas vagas" };
export default async function Page() {
  const a = await requireUser();
  const [mine, choices] = await Promise.all([sharedSpots(a.user.id), pendingChoices(db, a.user.id)]);
  const status = new Map((await Promise.all([...new Set(mine.map((m) => m.condo.id))].map((c) => garageMap(c)))).flat().map((s) => [s.id, s.status]));
  return (
    <>
      <PageHead title="Minhas vagas" />
      {mine.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{mine.map(({ spot: s, condo, unit, mates, releases }) => (
        <li key={s.id} className="card flex flex-col">
          <p className="font-display text-4xl font-light">{s.identifier}</p><p className="mt-1"><StatusBadge status={status.get(s.id) ?? "busy"} /></p>
          <p className="mt-2 text-muted">{unit && `${unit.block}, apto ${unit.number}. `}{condo.name}{s.location && `. ${s.location}`}{s.size && `. Tamanho ${s.size}`}</p>
          {mates.length > 0 && <p className="mt-2">Compartilhada com {names(mates)}, do mesmo apartamento.</p>}
          {releases.map((r) => <p key={r.startsAt.toISOString()} className="mt-2 rounded-xl bg-brand-soft p-3 text-sm text-ink">Liberada por {r.by}: {formatPeriod(r.startsAt, r.endsAt, condo.timezone)}. <Link className="link" href={`/app/liberacoes/${r.id}`}>Abrir</Link></p>)}
          <span className="mt-5" />
          {s.active && <Link href={`/app/vagas/liberar?vaga=${s.id}`} className="btn btn-primary mt-auto">Liberar esta vaga</Link>}
        </li>))}</ul> : <Empty title="Nenhuma vaga vinculada a você">{choices.length ? <Link className="link" href="/app/minha-vaga">Escolher minha vaga no mapa</Link> : "Só a administração pode vincular ou alterar a vaga do apartamento."}</Empty>}
      {mine.length > 0 && <p className="mt-6 text-muted">Algo errado com a sua vaga? Só a administração pode alterar. {choices.length > 0 && <Link className="link" href="/app/minha-vaga">Escolher a vaga do outro apartamento</Link>}</p>}
    </>
  );
}
