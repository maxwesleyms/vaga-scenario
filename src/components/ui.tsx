import { CalendarClock, CircleCheck, CircleParking, CircleSlash, CircleX, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { RESERVATION_STATUS, STATUS, type SpotStatus } from "@/lib/status";

const TONE: Record<SpotStatus, string> = {
  available: "text-available", busy: "text-busy", upcoming: "text-upcoming", reserved: "text-reserved", inactive: "text-inactive",
};
export const STATUS_ICON: Record<SpotStatus, LucideIcon> = {
  available: CircleCheck, busy: CircleX, upcoming: CalendarClock, reserved: CircleParking, inactive: CircleSlash,
};
/** Estado sempre com ícone e texto: a cor nunca é a única informação. */
export function StatusBadge({ status }: { status: SpotStatus }) {
  const Icon = STATUS_ICON[status];
  return <Badge tone={TONE[status]}><Icon size={15} aria-hidden />{STATUS[status].label}</Badge>;
}
export function Badge({ tone = "text-muted", children }: { tone?: string; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${tone}`}>{children}</span>;
}
export function ReservationBadge({ status }: { status: keyof typeof RESERVATION_STATUS }) {
  const tone = { pending: "text-upcoming", confirmed: "text-reserved", completed: "text-available", rejected: "text-busy", cancelled: "text-inactive" }[status];
  return <Badge tone={tone}>{RESERVATION_STATUS[status]}</Badge>;
}
export function PageHead({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="max-w-prose"><h1>{title}</h1>{children && <div className="mt-2 text-muted">{children}</div>}</div>{action}
    </header>
  );
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-line px-5 py-10 text-center"><p className="font-medium">{title}</p>{children && <div className="mx-auto mt-1 max-w-prose text-muted">{children}</div>}</div>;
}
export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "bad" }) {
  return <div role="status" className={`mb-5 rounded-xl border px-4 py-3 ${tone === "bad" ? "border-busy text-busy" : "border-line bg-brand-soft"}`}>{children}</div>;
}
export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return <div className="card py-4"><dt className="text-sm text-muted">{label}</dt><dd className="mt-1 font-display text-3xl font-light tabular-nums">{value}</dd></div>;
}
export function Stars({ score }: { score: number }) {
  return <span role="img" aria-label={`${score} de 5 estrelas`} className="tracking-widest text-upcoming">{"★".repeat(Math.round(score))}<span className="text-line">{"★".repeat(5 - Math.round(score))}</span></span>;
}
export function Rows({ items }: { items: [string, ReactNode][] }) {
  return <dl className="divide-y divide-line">{items.map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-x-6 gap-y-0.5 py-3"><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>;
}
