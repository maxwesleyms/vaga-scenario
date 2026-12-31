import { ReleaseItem } from "@/components/items";
import { Empty, PageHead } from "@/components/ui";
import { myReleases } from "@/server/queries";
import { requireUser } from "@/server/session";

export const metadata = { title: "Histórico" };
export default async function Page() {
  const rows = await myReleases((await requireUser()).user.id, false);
  return <><PageHead title="Histórico">Liberações encerradas e canceladas.</PageHead>{rows.length ? <ul className="grid gap-3 md:grid-cols-2">{rows.map((o) => <ReleaseItem key={o.reservation?.id ?? o.release.id} row={o} />)}</ul> : <Empty title="Nada por aqui ainda">As liberações aparecem aqui depois do término.</Empty>}</>;
}
