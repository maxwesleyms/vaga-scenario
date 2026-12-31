import Link from "next/link";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return <main id="conteudo" className="mx-auto grid min-h-dvh max-w-md content-center gap-5 p-6"><Logo /><h1>Página não encontrada</h1><p className="text-muted">O link pode ter sido trocado, cancelado ou digitado com erro. Peça um novo a quem compartilhou a vaga.</p><Link href="/" className="btn btn-quiet">Ir para o início</Link></main>;
}
