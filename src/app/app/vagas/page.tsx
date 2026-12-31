import Link from "next/link";
import { eq } from "drizzle-orm";
import { claimSpotAction } from "@/actions/app";
import { ActionForm, Field, Select, Submit } from "@/components/form";
import { Empty, PageHead, StatusBadge } from "@/components/ui";
import { db } from "@/db";
import { condominiums, spotClaims, spots } from "@/db/schema";
import { garageMap, myCondominiums, mySpots } from "@/server/queries";
import { requireUser } from "@/server/session";

export const metadata = { title: "Minhas vagas" };
export default async function Page() {
  const a = await requireUser();
  const [mine, condos, claims] = await Promise.all([mySpots(a.user.id), myCondominiums(a),
    db.select({ id: spotClaims.id, status: spotClaims.status, spot: spots.identifier, condo: condominiums.name }).from(spotClaims).innerJoin(spots, eq(spots.id, spotClaims.spotId)).innerJoin(condominiums, eq(condominiums.id, spotClaims.condominiumId)).where(eq(spotClaims.userId, a.user.id))]);
  const status = new Map((await Promise.all([...new Set(mine.map((m) => m.condo.id))].map((c) => garageMap(c)))).flat().map((s) => [s.id, s.status]));
  return (
    <>
      <PageHead title="Minhas vagas" />
      {mine.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{mine.map(({ spot: s, condo }) => (
        <li key={s.id} className="card flex flex-col">
          <p className="font-display text-4xl font-light">{s.identifier}</p><p className="mt-1"><StatusBadge status={status.get(s.id) ?? "busy"} /></p>
          <p className="mt-2 mb-5 text-muted">{condo.name}{s.location && `. ${s.location}`}{s.size && `. Tamanho ${s.size}`}</p>
          {s.active && <Link href={`/app/vagas/liberar?vaga=${s.id}`} className="btn btn-primary mt-auto">Liberar esta vaga</Link>}
        </li>))}</ul> : <Empty title="Nenhuma vaga vinculada a você">Peça o vínculo abaixo. A administração confere e autoriza.</Empty>}
      {condos.length > 0 && <section className="mt-10 max-w-xl"><h2>Pedir vínculo com uma vaga</h2>
        <ActionForm action={claimSpotAction} reset className="card mt-3 grid gap-4">
          <Select label="Condomínio" name="condominiumId">{condos.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Field label="Identificador da vaga" name="identifier" placeholder="G-025" autoCapitalize="characters" required /><Submit className="btn btn-quiet">Enviar pedido</Submit>
        </ActionForm>
        {claims.length > 0 && <ul className="mt-4 divide-y divide-line">{claims.map((c) => <li key={c.id} className="flex justify-between py-2.5"><span>{c.spot} ({c.condo})</span><span className="text-muted">{{ pending: "Aguardando", approved: "Aprovado", rejected: "Não aprovado" }[c.status]}</span></li>)}</ul>}
      </section>}
    </>
  );
}
