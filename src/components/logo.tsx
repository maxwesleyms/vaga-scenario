/**
 * Símbolo: a vaga vista em perspectiva forma um "V"; o ponto é a vaga livre (e quem a recebe);
 * o canto superior remete ao enquadramento da prancha e conecta as duas linhas.
 */
export function Mark({ size = 36, title }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path d="M7 11 L20.5 41" stroke="currentColor" strokeWidth="4.5" strokeLinecap="square" />
      <path d="M21 7 H42 L27.5 41" stroke="var(--accent)" strokeWidth="4.5" strokeLinecap="square" strokeLinejoin="miter" />
      <circle cx="24" cy="18.5" r="4.6" fill="currentColor" />
    </svg>
  );
}

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark size={size} />
      <span className="font-display text-[1.2rem] leading-none font-light tracking-[.06em] whitespace-nowrap">Vagas <span className="font-medium">Cenário</span></span>
    </span>
  );
}
