import type { ReactNode } from "react";
export function AuthCard({ title, lead, children, foot, wide }: { title: string; lead?: ReactNode; children: ReactNode; foot?: ReactNode; wide?: boolean }) {
  return (
    <div className={`mx-auto w-full px-4 py-6 sm:py-10 ${wide ? "max-w-xl" : "max-w-md"}`}>
      <h1>{title}</h1>{lead && <p className="mt-2 text-muted">{lead}</p>}
      <div className="card mt-6">{children}</div>{foot && <div className="mt-5 grid gap-1 text-[.95rem]">{foot}</div>}
    </div>
  );
}
