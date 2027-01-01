import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLink } from "./brand";
import { Preferences } from "./preferences";

/** Cabeçalho e rodapé das páginas abertas ao público. */
export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6"><BrandLink href="/" place="início" /><Preferences /></header>
      <main id="conteudo" className="flex-1">{children}</main>
      <footer className="mx-auto flex w-full max-w-6xl flex-wrap gap-x-6 gap-y-1 px-4 py-6 text-sm text-muted sm:px-6">
        {[["/privacidade", "Política de Privacidade"], ["/termos", "Termos de Uso"], ["/lgpd", "Seus direitos (LGPD)"]].map(([h, l]) => <Link key={h} href={h!} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{l}</Link>)}
      </footer>
    </div>
  );
}
