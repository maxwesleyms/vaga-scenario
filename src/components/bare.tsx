import type { ReactNode } from "react";
import { BrandLink } from "./brand";
import { Preferences } from "./preferences";

/** Página simples, sem menu, para quando um passo a passo não pode começar. */
export function Bare({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl px-4 pb-10 sm:px-6">
      <header className="flex items-center justify-between gap-3 py-3"><BrandLink href="/" place="início" size={28} /><Preferences /></header>
      <main id="conteudo" className="pt-5"><h1 className="mb-6">{title}</h1>{children}</main>
    </div>
  );
}
