"use client";
import { ImagePlus, Trash2 } from "lucide-react";
import { useContext, useEffect, useId, useRef, useState } from "react";
import { LOGO_MAX_BYTES } from "@/lib/brand";
import { CondoLogo } from "./brand";
import { FormContext } from "./form";

/** Reduz no aparelho antes de enviar: foto grande não trava o envio e os metadados (local, câmera) ficam de fora. */
async function shrink(file: File): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || 600, h = img.naturalHeight || 200;
    for (let k = Math.min(1, 720 / w, 240 / h); k > 0.02; k *= 0.7) {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
      if (blob && blob.size <= LOGO_MAX_BYTES) return new File([blob], "logo.png", { type: "image/png" });
    }
    throw new Error("grande demais");
  } finally { URL.revokeObjectURL(url); }
}

/** Campos enviados: `logo` (arquivo) e `logoRemove`. */
export function LogoField({ current, name = "" }: { current?: string | null; name?: string }) {
  const { state } = useContext(FormContext), id = useId(), input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<string | null>(null), [removed, setRemoved] = useState(false), [problem, setProblem] = useState("");
  const clear = () => { if (input.current) input.current.value = ""; setPicked(null); };
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked); }, [picked]);
  useEffect(() => {
    const form = input.current?.form, onReset = () => { setPicked(null); setRemoved(false); setProblem(""); };
    form?.addEventListener("reset", onReset);
    return () => form?.removeEventListener("reset", onReset);
  }, []);
  const choose = async (file?: File) => {
    setProblem("");
    if (!file) return clear();
    try {
      const small = await shrink(file), box = new DataTransfer();
      box.items.add(small);
      input.current!.files = box.files;
      setPicked(URL.createObjectURL(small)); setRemoved(false);
    } catch { clear(); setProblem("Não foi possível abrir esta imagem. Use PNG, JPG, WebP ou SVG."); }
  };
  const src = picked ?? (removed ? null : current), error = problem || state.fields?.logo;
  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium" id={`${id}-t`}>Logo do condomínio (opcional)</span>
      <div className="flex flex-wrap items-center gap-3">
        {src && <span className="rounded-xl border border-line"><CondoLogo src={src} alt={`Logo ${name}`.trim()} size={48} /></span>}
        <input ref={input} id={id} type="file" name="logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(e) => choose(e.target.files?.[0])} aria-labelledby={`${id}-t`} aria-describedby={`${id}-h`} aria-invalid={Boolean(error)} className="peer sr-only" />
        <label htmlFor={id} className="btn btn-quiet cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand"><ImagePlus size={18} aria-hidden />{src ? "Trocar imagem" : "Escolher imagem"}</label>
        {src && <button type="button" className="btn btn-sm text-muted" onClick={() => { clear(); setProblem(""); setRemoved(true); }}><Trash2 size={18} aria-hidden />Remover logo</button>}
        <input type="hidden" name="logoRemove" value={removed ? "on" : ""} />
      </div>
      <p id={`${id}-h`} className={`text-sm ${error ? "text-busy" : "text-muted"}`} role={error ? "alert" : undefined}>{error || "Aparece no topo no lugar do logo do Vagas OneVolt, sobre fundo branco. Prefira uma versão horizontal."}</p>
    </div>
  );
}
