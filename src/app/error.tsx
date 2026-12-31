"use client";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return <main id="conteudo" className="mx-auto grid min-h-[70dvh] max-w-md content-center gap-5 p-6"><h1>Não foi possível carregar</h1><p className="text-muted">O serviço pode estar temporariamente indisponível. Nada do que você salvou foi perdido.{error.digest && ` Referência: ${error.digest}.`}</p><button className="btn btn-primary" onClick={reset}>Tentar novamente</button></main>;
}
