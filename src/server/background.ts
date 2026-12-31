import { after } from "next/server";

/**
 * Executa depois da resposta (não atrasa nem revela, pelo tempo, se um e-mail existe).
 * Fora de uma requisição — testes e scripts — executa na hora.
 */
export async function background(task: () => Promise<unknown>) {
  const safe = async () => {
    try { await task(); } catch (e) { console.error("tarefa em segundo plano:", e instanceof Error ? e.message : e); }
  };
  try { after(safe); } catch { await safe(); }
}
