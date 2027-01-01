import "@fontsource-variable/albert-sans";
import "@fontsource/saira-semi-condensed/latin-300.css";
import "@fontsource/saira-semi-condensed/latin-400.css";
import "@fontsource/saira-semi-condensed/latin-500.css";
import "@fontsource/saira-semi-condensed/latin-600.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Motion } from "@/components/motion";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: { default: "Vagas OneVolt", template: "%s | Vagas OneVolt" },
  description: "Compartilhe sua vaga de garagem com moradores e visitantes do condomínio, com hora para começar e terminar.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#0c1416" }, { color: "#eef3f3" }] };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Lido no servidor: a página já chega no tema escolhido, sem piscar.
  const c = await cookies();
  const theme = c.get("vc_theme")?.value, motion = c.get("vc_motion")?.value;
  return (
    <html lang="pt-BR" data-theme={theme === "dark" || theme === "light" ? theme : undefined} data-motion={motion === "reduce" ? "reduce" : undefined} suppressHydrationWarning>
      <body>
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:p-3">Pular para o conteúdo</a>
        <Motion>{children}</Motion>
      </body>
    </html>
  );
}
