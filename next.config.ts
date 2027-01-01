import type { NextConfig } from "next";

// A CSP (com nonce por requisição) é definida em src/proxy.ts.
const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@node-rs/argon2", "pg", "nodemailer"],
  // Endereço antigo: os links já enviados por e-mail e WhatsApp continuam valendo. A rotina agendada não segue redirecionamento.
  async redirects() {
    return [{ source: "/:path((?!api/cron/).*)", has: [{ type: "host", value: "vagascenario.onevolt.com.br" }], destination: "https://vagas.onevolt.com.br/:path", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // Os links de convite carregam o token no caminho: nunca enviá-lo a terceiros.
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};
export default config;
