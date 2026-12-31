import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
export const E2E_DB = process.env.E2E_DATABASE_URL ?? "postgres://postgres@localhost:5433/vagas_e2e";
export default defineConfig({
  testDir: "tests/e2e", workers: 2, fullyParallel: false, timeout: 60_000, expect: { timeout: 8_000 }, reporter: "list",
  globalSetup: "./tests/e2e/setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, locale: "pt-BR", timezoneId: "America/Sao_Paulo", trace: "retain-on-failure", ...devices["Pixel 7"] },
  webServer: {
    command: `npx next start -p ${PORT}`, url: `http://localhost:${PORT}/entrar`, reuseExistingServer: false,
    env: {
      DATABASE_URL: E2E_DB, APP_URL: `http://localhost:${PORT}`, APP_SECRET: "segredo-exclusivo-de-teste-com-mais-de-32-caracteres", CRON_SECRET: "cron-de-teste",
      SUPERADMIN_EMAIL: "suporte@onevolt.com.br", EMAIL_TRANSPORT: "file",
    },
  },
});
