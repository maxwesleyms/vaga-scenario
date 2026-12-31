"use client";
import { MotionConfig, motion } from "motion/react";
import { type PointerEvent, type ReactNode } from "react";
import { useReduced } from "./preferences";

export function Motion({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion={useReduced() ? "always" : "never"}>{children}</MotionConfig>;
}
/** Entrada de página. Só desloca (nunca esconde): o conteúdo é legível mesmo sem JavaScript. */
export function PageTransition({ children }: { children: ReactNode }) {
  return <motion.div initial={{ y: 10 }} animate={{ y: 0 }} transition={{ duration: 0.3, ease: "easeOut" }}>{children}</motion.div>;
}
/** Cartão com leve inclinação em profundidade, apenas com mouse. */
export function Tilt({ children, className = "" }: { children: ReactNode; className?: string }) {
  const reduced = useReduced();
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.transform = `perspective(700px) rotateY(${((e.clientX - r.left) / r.width - 0.5) * 7}deg) rotateX(${(0.5 - (e.clientY - r.top) / r.height) * 7}deg)`;
  };
  return <div onPointerMove={move} onPointerLeave={(e) => { e.currentTarget.style.transform = ""; }} className={`transition-transform duration-200 ease-out ${className}`}>{children}</div>;
}
