import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["tests/{unit,integration}/**/*.test.ts"],
    // Os testes de integração compartilham um banco: um arquivo por vez.
    fileParallelism: false,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://postgres@localhost:5433/vagas_test",
      APP_SECRET: "segredo-exclusivo-de-teste-com-mais-de-32-caracteres", APP_URL: "http://localhost:3000",
      SUPERADMIN_EMAIL: "suporte@onevolt.com.br", EMAIL_TRANSPORT: "smtp", SMTP_HOST: "smtp.teste",
    },
  },
});
