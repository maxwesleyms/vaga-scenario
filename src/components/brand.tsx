"use client";
import Link from "next/link";
import { createContext, type ReactNode, useContext } from "react";
import type { Brand } from "@/lib/brand";
import { Logo } from "./logo";

const BrandContext = createContext<Brand | null>(null);
export function BrandProvider({ brand, children }: { brand: Brand | null; children: ReactNode }) {
  return <BrandContext value={brand}>{children}</BrandContext>;
}

/** Fundo sempre claro: logos costumam ser feitos para papel branco e sumiriam no tema escuro. */
export function CondoLogo({ src, alt, size }: { src: string; alt: string; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- imagem pequena, já reduzida no envio e com cache próprio
  return <span className="inline-flex max-w-full items-center rounded-lg bg-white px-2 py-1"><img src={src} alt={alt} style={{ height: size }} className="w-auto max-w-[9.5rem] object-contain sm:max-w-[13rem]" /></span>;
}

/** Logo do condomínio, quando ele é conhecido e tem um; senão, o do sistema. */
export function BrandLogo({ size = 34 }: { size?: number }) {
  const b = useContext(BrandContext);
  return b ? <CondoLogo src={b.src} alt={b.name} size={size + 4} /> : <Logo size={size} />;
}
export function BrandLink({ href, place, size }: { href: string; place: string; size?: number }) {
  const b = useContext(BrandContext);
  return <Link href={href} aria-label={`${b?.name ?? "Vagas OneVolt"}, ${place}`} className="min-w-0"><BrandLogo size={size} /></Link>;
}
