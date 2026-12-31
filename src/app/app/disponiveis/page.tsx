import Link from "next/link";
import { reserveCommunityAction } from "@/actions/app";
import { ActionForm, Check, Field, Submit } from "@/components/form";
import { Empty, PageHead } from "@/components/ui";
import { formatPeriod } from "@/lib/time";
import { communityReleases } from "@/server/queries";
import { requireUser } from "@/server/session";

export const metadata = { title: "Usar uma vaga" };
export default async function Page() {
  const rows = await communityReleases(await requireUser());
  return (
    <>
      <PageHead title="Usar uma vaga">Vagas que outros moradores ofereceram ao condomínio.</PageHead>
      {rows.length ? <ul className="grid items-start gap-4 md:grid-cols-2">{rows.map(({ release: r, spot, location, condo }) => (
        <li key={r.id} className="card"><p className="font-display text-3xl font-light">{spot}</p><p className="mt-1 font-medium">{formatPeriod(r.startsAt, r.endsAt, condo.timezone)}</p><p className="text-muted">{condo.name}{location && `. ${location}`}</p>{r.notes && <p className="mt-2 whitespace-pre-line text-muted">{r.notes}</p>}
          <details className="mt-3"><summary className="btn btn-quiet">Reservar</summary>
            <ActionForm action={reserveCommunityAction} hidden={{ releaseId: r.id, rulesVersion: String(condo.rulesVersion) }} className="mt-4 grid gap-3">
              <p className="max-h-40 overflow-y-auto rounded-xl bg-sunken p-4 text-sm whitespace-pre-line text-muted" tabIndex={0}>{condo.rulesText || "Use a vaga somente no período autorizado e respeite a sinalização da garagem."}</p>
              {condo.requirePlate && <Field label="Placa do veículo" name="plate" maxLength={8} autoCapitalize="characters" required />}
              <p className="text-sm text-muted">Seu nome e e-mail ficam visíveis para o dono da vaga.</p>
              <Check name="accept" label="Li e aceito as regras de utilização" /><Submit>{condo.requiresApproval ? "Pedir para usar" : "Confirmar reserva"}</Submit>
            </ActionForm></details></li>))}</ul> : <Empty title="Nenhuma vaga oferecida no momento">Quem libera uma vaga pode escolher mostrá-la aqui. <Link className="link" href="/app/vagas/liberar">Liberar a minha</Link></Empty>}
    </>
  );
}
