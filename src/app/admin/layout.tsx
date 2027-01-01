import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLink, BrandProvider } from "@/components/brand";
import { AdminNav } from "@/components/nav";
import { Preferences } from "@/components/preferences";
import type { Permission } from "@/lib/permissions";
import { canAnywhere } from "@/server/access";
import { adminBrand } from "@/server/condo-logo";
import { requireAdmin } from "@/server/session";

const ITEMS: [string, string, Permission][] = [
  ["", "Visão geral", "admin.acessar"], ["/usuarios", "Usuários", "usuarios.ver"], ["/perfis", "Perfis", "perfis.ver"], ["/permissoes", "Permissões", "perfis.ver"], ["/condominios", "Condomínios", "condominios.ver"],
  ["/blocos", "Blocos", "blocos.ver"], ["/apartamentos", "Apartamentos", "apartamentos.ver"], ["/vagas", "Vagas", "vagas.ver"], ["/reservas", "Reservas", "reservas.ver"], ["/avaliacoes", "Avaliações", "avaliacoes.ver"],
  ["/relatorios", "Relatórios", "relatorios.ver"], ["/configuracoes", "Configurações", "configuracoes.ver"], ["/auditoria", "Auditoria", "auditoria.ver"], ["/lgpd", "Solicitações LGPD", "lgpd.atender"],
];
// Cada página repete a verificação: o menu só organiza, não protege.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const a = await requireAdmin(), brand = await adminBrand(a);
  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 sm:px-6">
      <header className="flex items-center justify-between gap-2 py-3"><BrandProvider brand={brand}><BrandLink href="/admin" place="administração" size={30} /></BrandProvider><span className="flex items-center"><Link href="/app" className="btn btn-sm text-muted"><ArrowLeft size={18} aria-hidden />Painel do morador</Link><span className="hidden sm:block"><Preferences /></span></span></header>
      <div className="grid gap-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-10"><aside><AdminNav items={ITEMS.filter(([, , p]) => canAnywhere(a, p)).map(([h, label]) => ({ href: `/admin${h}`, label }))} /></aside><main id="conteudo" className="min-w-0 pt-1">{children}</main></div>
    </div>
  );
}
