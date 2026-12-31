import type { ReactNode } from "react";
import { db } from "@/db";
import { LEGAL_VERSION } from "@/lib/legal";
import { getSettings, SETTING_DEFAULTS } from "@/server/settings";

export async function LegalPage({ title, sections }: { title: string; sections: [string, ReactNode][] }) {
  const s = await getSettings(db).catch(() => SETTING_DEFAULTS);
  return (
    <article className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1>{title}</h1>
      <p className="mt-2 text-sm text-muted">Versão {LEGAL_VERSION}.{s.controller_name && ` Responsável pelo tratamento: ${s.controller_name}.`}{s.privacy_email && ` Contato: ${s.privacy_email}.`}</p>
      {sections.map(([h, body]) => <section key={h} className="mt-8 leading-relaxed [&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5"><h2>{h}</h2><div className="mt-2 text-muted">{body}</div></section>)}
    </article>
  );
}
