import Link from "next/link";
import type { ReactNode } from "react";

export function Pager({ page, more, path, query = {} }: { page: number; more: boolean; path: string; query?: Record<string, string> }) {
  if (!page && !more) return null;
  const to = (p: number) => `${path}?${new URLSearchParams({ ...query, p: String(p) })}`;
  return <nav aria-label="Páginas" className="mt-5 flex items-center justify-between">{page > 0 ? <Link className="btn btn-quiet btn-sm" href={to(page - 1)}>Anterior</Link> : <span />}<span className="text-sm text-muted">Página {page + 1}</span>{more ? <Link className="btn btn-quiet btn-sm" href={to(page + 1)}>Próxima</Link> : <span />}</nav>;
}
export const pageOf = (v: unknown) => Math.min(10_000, Math.max(0, Math.trunc(Number(v)) || 0));
export function Panel({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return <details open={open} className="card mb-6 py-0"><summary className="flex min-h-14 items-center font-display text-lg">{title}</summary><div className="pb-5">{children}</div></details>;
}
export function CondoTabs({ condos, current, path }: { condos: { id: string; name: string }[]; current: string; path: string }) {
  if (condos.length < 2) return null;
  return <nav aria-label="Condomínio" className="mb-5 flex flex-wrap gap-x-5">{condos.map((c) => <Link key={c.id} href={`${path}?c=${c.id}`} aria-current={c.id === current ? "true" : undefined} className={`inline-flex min-h-11 items-center ${c.id === current ? "font-medium" : "link"}`}>{c.name}</Link>)}</nav>;
}
