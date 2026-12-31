"use client";
import { CalendarCheck, CircleUserRound, House, KeySquare, ParkingSquare } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const APP = [
  { href: "/app", label: "Início", icon: House, tour: "inicio" }, { href: "/app/vagas", label: "Minhas vagas", icon: ParkingSquare, tour: "vagas" },
  { href: "/app/disponiveis", label: "Usar vaga", icon: KeySquare, tour: "disponiveis" }, { href: "/app/reservas", label: "Reservas", icon: CalendarCheck, tour: "reservas" },
  { href: "/app/conta", label: "Conta", icon: CircleUserRound, tour: "conta" },
];
export function AppNav() {
  const path = usePathname();
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:bg-transparent md:pb-0">
      <ul className="mx-auto flex max-w-lg justify-around md:gap-1">
        {APP.map(({ href, label, icon: Icon, tour }) => {
          const on = href === "/app" ? path === href : path.startsWith(href);
          return (
            <li key={href} className="flex-1 md:flex-none" data-tour={tour}>
              <Link href={href} aria-current={on ? "page" : undefined} className={`relative flex min-h-15 flex-col items-center justify-center gap-1 px-1 text-xs whitespace-nowrap no-underline md:min-h-11 md:px-3 md:text-sm ${on ? "text-brand" : "text-muted hover:text-ink"}`}>
                {on && <motion.span layoutId="nav-on" className="absolute inset-x-2 top-0 h-0.5 bg-accent md:top-auto md:bottom-0" transition={{ duration: 0.25 }} />}
                <Icon size={22} strokeWidth={1.6} aria-hidden className="md:hidden" />{label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function AdminNav({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname(), router = useRouter();
  const current = items.findLast((i) => path === i.href || (i.href !== "/admin" && path.startsWith(i.href)))?.href;
  return (
    <nav aria-label="Administração" data-tour="menu">
      <label className="md:hidden"><span className="sr-only">Seção</span>
        <select className="input" value={current} onChange={(e) => router.push(e.target.value)}>{items.map((i) => <option key={i.href} value={i.href}>{i.label}</option>)}</select>
      </label>
      <ul className="hidden gap-0.5 md:grid">
        {items.map((i) => <li key={i.href}><Link href={i.href} aria-current={i.href === current ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg px-3 no-underline ${i.href === current ? "bg-brand-soft font-medium" : "text-muted hover:bg-sunken hover:text-ink"}`}>{i.label}</Link></li>)}
      </ul>
    </nav>
  );
}
