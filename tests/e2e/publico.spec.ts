import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("cabeçalhos de segurança e CSP sem script embutido", async ({ page }) => {
  const h = (await page.goto("/"))!.headers();
  expect(h["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'(;|$)/);
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["strict-transport-security"]).toBeTruthy();
  expect(h["x-powered-by"]).toBeUndefined();
});

for (const theme of ["light", "dark"] as const)
  test(`páginas públicas acessíveis no tema ${theme}`, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "vc_theme", value: theme, url: baseURL! }]);
    for (const p of ["/", "/entrar", "/recuperar", "/redefinir", "/verificar", "/primeiro-acesso", "/lgpd", "/privacidade", "/termos"]) {
      await page.goto(p);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`), p).toEqual([]);
    }
  });

test("tema e redução de animações persistem", async ({ page }) => {
  await page.goto("/entrar");
  const dark = page.getByRole("button", { name: "Modo escuro" });
  const before = await dark.getAttribute("aria-pressed");
  await dark.click();
  await expect(dark).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
  await page.getByRole("button", { name: "Reduzir animações" }).click();
  await page.reload();
  await expect(dark).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
});

test("a garagem sempre abre na planta e muda para 3D pelo botão", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const map = page.getByRole("region", { name: "Mapa da garagem" }), to3d = map.getByRole("button", { name: "Ver em 3D" });
  await expect(map.locator("svg text").first()).toBeAttached();
  await expect(map.locator("canvas")).toHaveCount(0);
  test.skip(!(await to3d.count()), "sem WebGL neste ambiente");
  await to3d.click();
  await expect(map.locator("canvas")).toBeVisible();
  await page.reload();
  await expect(to3d).toBeVisible();
  await expect(map.locator("canvas")).toHaveCount(0);
});

test("sem WebGL, a planta 2D assume", async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto("/");
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Mapa da garagem" }).locator("svg rect").nth(30)).toBeAttached();
});

test("área restrita exige login; links falsos não revelam nada", async ({ page, request }) => {
  for (const p of ["/app", "/admin", "/admin/usuarios"]) { await page.goto(p); await expect(page).toHaveURL(/\/entrar/); }
  expect((await request.get("/v/token-inexistente")).status()).toBe(404);
  expect((await request.get("/r/token-inexistente")).status()).toBe(404);
  expect((await request.get("/api/meus-dados")).status()).toBe(401);
  expect((await request.get("/api/relatorio")).status()).toBe(403);
});

test("registra solicitação LGPD com protocolo", async ({ page }) => {
  await page.goto("/lgpd");
  await page.getByLabel("Nome completo").fill("Titular Teste");
  await page.getByLabel("E-mail para resposta").fill("titular@exemplo.com");
  await page.getByLabel("O que você precisa").selectOption("acesso");
  await page.getByLabel("Descreva o pedido").fill("Quero saber quais dados existem.");
  await page.getByRole("button", { name: "Enviar solicitação" }).click();
  await expect(page.getByRole("status")).toContainText(/LGPD-\d{4}-\w{8}/);
});
