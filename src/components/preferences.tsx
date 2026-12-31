"use client";
import { Moon, Sun, Zap, ZapOff } from "lucide-react";
import { type MouseEvent, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

const root = () => document.documentElement;
const save = (k: string, v: string) => { document.cookie = `${k}=${v}; path=/; max-age=31536000; samesite=lax`; window.dispatchEvent(new Event("vc-prefs")); };
const sub = (fn: () => void) => {
  const m = [matchMedia("(prefers-color-scheme: dark)"), matchMedia("(prefers-reduced-motion: reduce)")];
  window.addEventListener("vc-prefs", fn); m.forEach((q) => q.addEventListener("change", fn));
  return () => { window.removeEventListener("vc-prefs", fn); m.forEach((q) => q.removeEventListener("change", fn)); };
};
const isDark = () => root().dataset.theme === "dark" || (!root().dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
const isReduced = () => root().dataset.motion === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
export const useDark = () => useSyncExternalStore(sub, isDark, () => false);
export const useReduced = () => useSyncExternalStore(sub, isReduced, () => false);

const btn = "grid size-11 place-items-center rounded-xl text-muted transition hover:bg-sunken hover:text-ink";

export function Preferences() {
  const dark = useDark(), reduced = useReduced();
  const toggle = (e: MouseEvent<HTMLButtonElement>) => {
    const apply = () => { root().dataset.theme = dark ? "light" : "dark"; save("vc_theme", dark ? "light" : "dark"); };
    if (reduced || !document.startViewTransition) return apply();
    const r = e.currentTarget.getBoundingClientRect();
    root().style.setProperty("--tx", `${r.left + r.width / 2}px`);
    root().style.setProperty("--ty", `${r.top + r.height / 2}px`);
    root().classList.add("theme-switch");
    document.startViewTransition(() => flushSync(apply)).finished.finally(() => root().classList.remove("theme-switch"));
  };
  return (
    <span className="flex">
      <button type="button" className={btn} onClick={() => { root().dataset.motion = reduced ? "full" : "reduce"; save("vc_motion", reduced ? "full" : "reduce"); }} aria-pressed={reduced} aria-label="Reduzir animações" title="Reduzir animações">
        {reduced ? <ZapOff size={20} /> : <Zap size={20} />}
      </button>
      <button type="button" className={btn} onClick={toggle} aria-pressed={dark} aria-label="Modo escuro" title="Modo escuro">{dark ? <Sun size={20} /> : <Moon size={20} />}</button>
    </span>
  );
}
