import { Bell, LogOut, Settings2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { logoutAction } from "@/actions/auth";
import { BrandLink, BrandProvider } from "@/components/brand";
import { AppNav } from "@/components/nav";
import { Preferences } from "@/components/preferences";
import { db } from "@/db";
import { canAnywhere } from "@/server/access";
import { residentBrand } from "@/server/condo-logo";
import { unreadCount } from "@/server/queries";
import { maybeTick } from "@/server/scheduler";
import { requireUser } from "@/server/session";

const icon = "relative grid size-11 place-items-center rounded-xl text-muted transition hover:bg-sunken hover:text-ink";
export default async function AppLayout({ children }: { children: ReactNode }) {
  const a = await requireUser();
  await maybeTick(db);
  const [unread, brand] = await Promise.all([unreadCount(a.user.id), residentBrand(a)]);
  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 sm:px-6 md:pb-12">
      <header className="flex items-center justify-between gap-2 py-3">
        <BrandProvider brand={brand}><BrandLink href="/app" place="painel" size={30} /></BrandProvider>
        <div className="hidden md:block"><AppNav /></div>
        <div className="flex">
          <span className="hidden sm:block"><Preferences /></span>
          {canAnywhere(a, "admin.acessar") && <Link href="/admin" className={icon} aria-label="Administração" title="Administração"><Settings2 size={20} /></Link>}
          <Link href="/app/notificacoes" className={icon} aria-label={unread ? `Notificações, ${unread} não lidas` : "Notificações"} title="Notificações"><Bell size={20} />{unread > 0 && <span aria-hidden className="absolute top-1 right-1 grid min-w-4.5 place-items-center rounded-full bg-busy px-1 text-[.7rem] font-semibold text-surface">{unread > 99 ? "99+" : unread}</span>}</Link>
          <form action={logoutAction}><button className={icon} aria-label="Sair" title="Sair"><LogOut size={20} /></button></form>
        </div>
      </header>
      <main id="conteudo" className="pt-4">{children}</main>
      <div className="md:hidden"><AppNav /></div>
    </div>
  );
}
