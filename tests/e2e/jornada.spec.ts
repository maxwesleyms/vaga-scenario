import { existsSync, readdirSync, readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { Pool } from "pg";
import { E2E_DB } from "../../playwright.config";

test.describe.configure({ mode: "serial" });
const PASS = "Garagem#Segura27";
type Mail = { to: string; subject: string; code?: string; action?: { url: string } };
async function mail(to: string, pick: (m: Mail) => unknown): Promise<Mail> {
  let found: Mail | undefined;
  await expect.poll(() => {
    if (!existsSync(".mail")) return false;
    found = readdirSync(".mail").sort().map((f) => { try { return JSON.parse(readFileSync(`.mail/${f}`, "utf8")) as Mail; } catch { return null; } }).filter((m): m is Mail => Boolean(m && m.to === to && pick(m))).at(-1);
    return Boolean(found);
  }).toBe(true);
  return found!;
}
/** Sem violações graves de acessibilidade e sem rolagem lateral. */
async function healthy(page: Page) {
  // Mede em repouso: no meio de uma transição de cor o contraste não é o real.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)));
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`), page.url()).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `rolagem lateral em ${page.url()}`).toBeLessThanOrEqual(0);
}
const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="600"><rect width="1800" height="600" fill="#123a5a"/><circle cx="300" cy="300" r="180" fill="#f2b233"/><rect x="600" y="230" width="1000" height="140" fill="#fff"/></svg>';
/** O logo do condomínio ocupa o lugar do logo do sistema no topo e a imagem carrega. */
async function showsCondoLogo(page: Page) {
  const img = page.locator("header").getByRole("img", { name: "Scenario Campolim" });
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(100);
  await expect(page.locator("header").getByText("OneVolt")).toHaveCount(0);
}
const next = (page: Page, name = "Próximo") => page.getByRole("button", { name, exact: true }).click();
const skipTour = async (page: Page) => { await page.getByRole("button", { name: "Pular tutorial" }).click(); };

/** Libera pelo passo a passo, aceitando os horários sugeridos. */
async function release(spot: string, community = false) {
  await resident.goto("/app/vagas/liberar");
  await next(resident);
  await expect(resident.getByText("Escolha uma vaga")).toBeVisible();
  await resident.locator("label", { hasText: `Vaga ${spot}` }).click();
  for (let i = 0; i < 3; i++) await next(resident);
  const all = resident.getByLabel(/Mostrar também aos moradores/);
  await expect(all).toBeChecked();
  if (!community) await all.uncheck();
  await next(resident);
  await next(resident, "Liberar vaga");
}

let root: Page, resident: Page, visitor: Page, inviteUrl = "", reservationUrl = "", routeUrl = "";
const contexts: BrowserContext[] = [], errors: string[] = [];
test.beforeAll(async ({ browser }) => {
  for (let i = 0; i < 3; i++) contexts.push(await browser.newContext());
  [root, resident, visitor] = (await Promise.all(contexts.map((c) => c.newPage()))) as [Page, Page, Page];
  for (const p of [root, resident, visitor]) {
    p.on("dialog", (d) => d.accept());
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => { if (m.type() === "error" && !/WebGL|GPU|status of 4/.test(m.text())) errors.push(m.text()); });
  }
});
test.afterAll(async () => { await Promise.all(contexts.map((c) => c.close())); });

test("superadministrador faz o primeiro acesso sem senha padrão", async () => {
  await root.goto("/primeiro-acesso");
  await root.getByLabel("E-mail").fill("suporte@onevolt.com.br");
  await root.getByRole("button", { name: "Enviar link" }).click();
  await expect(root.getByRole("status")).toContainText("Se houver um convite");
  await root.goto((await mail("suporte@onevolt.com.br", (m) => m.action)).action!.url);
  await healthy(root);
  await root.getByRole("button", { name: "Enviar código" }).click();
  await expect(root.getByRole("status")).toContainText("Código enviado");
  // O código fica no primeiro passo, junto do e-mail.
  await next(root);
  await expect(root.getByText("Preencha para continuar")).toBeVisible();
  await expect(root.getByRole("heading", { name: "Confirme seu e-mail" })).toBeVisible();
  await root.getByLabel("Código de 6 números").fill((await mail("suporte@onevolt.com.br", (m) => m.code)).code!);
  await next(root);
  await healthy(root);
  await root.getByLabel("Senha", { exact: true }).fill(PASS);
  await root.getByLabel("Confirmar senha").fill(PASS);
  await root.getByLabel(/Li e aceito/).check();
  await root.getByRole("button", { name: "Ativar acesso" }).click();
  await expect(root).toHaveURL(/\/admin$/);
  await skipTour(root);
  await healthy(root);
});

test("cadastra condomínio, bloco, apartamentos, regras e vagas da planta", async () => {
  await root.goto("/admin/condominios");
  await root.getByLabel("Nome").fill("Scenario Campolim");
  await root.locator('input[name="logo"]').setInputFiles({ name: "nota.png", mimeType: "image/png", buffer: Buffer.from("não é imagem") });
  await expect(root.getByText(/Não foi possível abrir esta imagem/)).toBeVisible();
  await root.locator('input[name="logo"]').setInputFiles({ name: "logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from(LOGO) });
  await expect(root.getByRole("button", { name: "Remover logo" })).toBeVisible();
  await healthy(root);
  await root.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(root.getByText("Sem endereço")).toBeVisible();
  await showsCondoLogo(root);
  await root.locator("summary", { hasText: "Sem endereço" }).click();
  await root.getByRole("button", { name: "Importar vagas da planta" }).click();
  await expect(root.getByText("104 vaga(s) importada(s) da planta.")).toBeVisible();
  await root.goto("/admin/blocos");
  await root.getByLabel("Novo bloco").fill("Torre");
  await root.getByRole("button", { name: "Cadastrar bloco" }).click();
  await expect(root.getByText("Bloco salvo.")).toBeVisible();
  await root.goto("/admin/apartamentos");
  await root.getByLabel("Números").fill("101-104, 201");
  await root.getByRole("button", { name: "Cadastrar apartamentos" }).click();
  await expect(root.getByText("5 apartamento(s) cadastrado(s).")).toBeVisible();
  await root.goto("/admin/configuracoes");
  await root.getByLabel("Regras de utilização").fill("Estacione de ré e respeite 10 km/h.");
  await root.getByRole("button", { name: "Salvar regras" }).click();
  await expect(root.getByText("Regras atualizadas.")).toBeVisible();
});

test("morador se cadastra, confirma o e-mail e aguarda autorização", async () => {
  await resident.goto("/cadastro");
  await healthy(resident);
  await next(resident);
  await expect(resident.getByText("Preencha para continuar")).toHaveCount(2);
  await resident.getByLabel("Nome completo").fill("Marina Prado");
  await resident.getByLabel("E-mail").fill("marina@exemplo.com");
  await resident.getByLabel("E-mail").press("Enter");
  await expect(resident.getByRole("heading", { name: "Onde você mora?" })).toBeFocused();
  await resident.getByLabel("Apartamento").fill("999");
  await healthy(resident);
  await next(resident);
  await resident.getByLabel("Senha", { exact: true }).fill("curta");
  await resident.getByLabel("Confirmar senha").fill("diferente");
  const send = () => next(resident, "Receber código por e-mail");
  await send();
  await expect(resident.getByText("Use pelo menos 10 caracteres")).toBeVisible();
  await resident.getByLabel("Senha", { exact: true }).fill(PASS);
  await resident.getByLabel(/Li e aceito/).check();
  await send();
  await expect(resident.getByText("As senhas não são iguais")).toBeVisible();
  await healthy(resident);
  await resident.getByLabel("Confirmar senha").fill(PASS);
  await send();
  // O erro do servidor leva de volta à tela do campo, sem perder o que foi digitado.
  await expect(resident.getByRole("alert").filter({ hasText: "Apartamento não localizado" })).toBeVisible();
  await expect(resident.getByRole("heading", { name: "Onde você mora?" })).toBeVisible();
  await next(resident, "Voltar");
  await expect(resident.getByLabel("Nome completo")).toHaveValue("Marina Prado");
  await next(resident);
  await resident.getByLabel("Apartamento").fill("101");
  await next(resident);
  await send();
  await expect(resident).toHaveURL(/verificar/);
  const { code } = await mail("marina@exemplo.com", (m) => m.code);
  await resident.getByLabel("Código de 6 números").fill(code === "000000" ? "000001" : "000000");
  await resident.getByRole("button", { name: "Confirmar" }).click();
  await expect(resident.getByRole("alert").filter({ hasText: "inválido ou expirado" })).toBeVisible();
  await resident.getByLabel("Código de 6 números").fill(code!);
  await resident.getByRole("button", { name: "Confirmar" }).click();
  await expect(resident.getByText(/aguarda autorização/)).toBeVisible();
  await resident.goto("/admin/usuarios");
  await expect(resident).toHaveURL(/\/app\?negado=1/);
});

test("administração cadastra vagas de um andar sem planta", async () => {
  await root.goto("/admin/vagas");
  await root.locator("summary", { hasText: "Cadastrar várias vagas de um andar" }).click();
  await root.getByLabel("Números das vagas").fill("100-126");
  await root.locator("form", { hasText: "Números das vagas" }).getByLabel("Andar").selectOption({ label: "3º piso" });
  await root.getByRole("button", { name: "Cadastrar vagas do andar" }).click();
  await expect(root.getByText("27 vaga(s) cadastrada(s).")).toBeVisible();
  await healthy(root);
});

test("no primeiro acesso o morador autorizado escolhe a vaga, uma única vez", async () => {
  await root.goto("/admin/usuarios");
  await root.getByRole("button", { name: "Autorizar", exact: true }).first().click();
  await expect(root.getByText("Aguardando autorização")).toHaveCount(0);
  await resident.goto("/app");
  await showsCondoLogo(resident);
  await expect(resident).toHaveURL(/\/app\/minha-vaga/);
  await healthy(resident);
  await resident.getByRole("button", { name: "Depois" }).click();
  await expect(resident.getByText("Falta indicar a vaga do seu apartamento.")).toBeVisible();
  await resident.getByRole("link", { name: "Escolher no mapa" }).click();
  const button = (name: string | RegExp) => resident.getByRole("button", { name }), number = resident.getByLabel("Ou pelo número");
  await button("Meu apartamento não tem vaga").click();
  await expect(resident.getByText("Sem vaga")).toBeVisible();
  await button("Voltar").click();
  await button("Começar").click();
  await button("Próximo").click();
  await expect(resident.getByText("Escolha o piso para continuar.")).toBeVisible();
  await button(/^3º piso/).click();
  await healthy(resident);
  await button("Próximo").click();
  await expect(resident.getByText("Disposição ilustrativa")).toBeVisible();
  await button("Próximo").click();
  await expect(resident.getByText(/para continuar/)).toBeVisible();
  await button("Voltar").click();
  await button(/^2º piso/).click();
  await button("Próximo").click();
  await expect(resident.getByText("Disposição ilustrativa")).toHaveCount(0);
  await number.selectOption({ label: "G-070" });
  await expect(resident.getByText("Vaga G-070, 2º piso, para o Apto 101")).toBeVisible();
  await number.selectOption({ label: "G-025" });
  await expect(resident.getByText("Térreo. As verdes")).toBeVisible();
  await healthy(resident);
  await button("Próximo").click();
  await expect(resident.getByRole("heading", { name: "Está tudo certo?" })).toBeFocused();
  await expect(resident.getByText("Vaga G-025", { exact: true })).toBeVisible();
  await healthy(resident);
  await button("Confirmar").click();
  await expect(resident.getByText("sua escolha está ligada ao seu apartamento")).toBeVisible();
  await resident.goto("/app/minha-vaga");
  await expect(resident).toHaveURL(/\/app$/);
  await resident.goto("/app/vagas");
  await expect(resident.getByText("Torre, apto 101")).toBeVisible();
  await root.goto("/admin/vagas");
  await expect(root.locator("summary", { hasText: "Torre, 101. Marina Prado" })).toBeVisible();
  await healthy(root);
});

test("a administração dá uma segunda vaga ao apartamento e o morador completa a escolha", async () => {
  await root.goto("/admin/apartamentos");
  await root.locator("summary", { hasText: "Alterar quantas vagas um apartamento tem" }).click();
  const form = root.locator("form", { hasText: "Salvar quantidade" }), setCount = async (n: string) => {
    await form.getByLabel("Apartamentos", { exact: true }).fill("101"); await form.getByLabel("Vagas de cada um").fill(n);
    await form.getByRole("button", { name: "Salvar quantidade" }).click();
    await expect(root.getByText(n === "1" ? "1 vaga" : `${n} vagas`, { exact: true })).toBeVisible();
  };
  await setCount("3");
  await healthy(root);
  await resident.goto("/app");
  await expect(resident.getByRole("heading", { name: /Faltam 2 vagas/ })).toBeVisible();
  const button = (name: string | RegExp) => resident.getByRole("button", { name }), number = resident.getByLabel("Ou pelo número");
  await expect(button("Meu apartamento não tem vaga")).toHaveCount(0);
  await button("Começar").click();
  await button(/^2º piso/).click();
  await button("Próximo").click();
  await number.selectOption({ label: "G-064" });
  await button("Próximo").click();
  await expect(resident.getByRole("heading", { name: "Em qual piso fica a sua 2ª vaga?" })).toBeVisible();
  await button(/^Térreo/).click();
  await button("Próximo").click();
  await expect(number.locator("option", { hasText: "G-064" })).toHaveCount(0);
  await number.selectOption({ label: "G-030" });
  await button("Próximo").click();
  await expect(resident.getByText("Vaga G-064", { exact: true })).toBeVisible();
  await expect(resident.getByText("Vaga G-030", { exact: true })).toBeVisible();
  await healthy(resident);
  await button("Confirmar").click();
  await expect(resident.getByText("sua escolha está ligada ao seu apartamento")).toBeVisible();
  await resident.goto("/app/vagas");
  await expect(resident.getByRole("link", { name: "Liberar esta vaga" })).toHaveCount(3);
});

test("morador percorre o tutorial, que não volta depois de concluído", async () => {
  await resident.goto("/app");
  await expect(resident.getByRole("heading", { name: "Painel principal" })).toBeVisible();
  for (let i = 0; i < 7; i++) await resident.getByRole("button", { name: "Próximo" }).click();
  await resident.getByRole("button", { name: "Voltar" }).click();
  await resident.getByRole("button", { name: "Próximo" }).click();
  await resident.getByRole("button", { name: "Concluir" }).click();
  await expect.poll(async () => { await resident.reload(); await resident.waitForTimeout(1200); return resident.locator("dialog[open]").count(); }).toBe(0);
  await expect(resident.getByRole("button", { name: "Rever tutorial" })).toBeVisible();
  await healthy(resident);
});

test("libera a vaga, recusa conflito e gera a mensagem do WhatsApp", async () => {
  await resident.goto("/app/vagas");
  await resident.getByRole("link", { name: "Liberar esta vaga" }).first().click();
  await expect(resident.getByRole("heading", { name: "A partir de quando a vaga G-025 fica livre?" })).toBeVisible();
  await healthy(resident);
  const start = await resident.getByLabel("Data inicial").inputValue();
  await resident.getByLabel("Data inicial").fill("2020-01-01");
  await next(resident);
  await expect(resident.getByText("Horário já passou")).toBeVisible();
  await resident.getByLabel("Data inicial").fill(start);
  await next(resident);
  await next(resident, "8 horas");
  await expect(resident.getByRole("button", { name: "8 horas", exact: true })).toHaveAttribute("aria-pressed", "true");
  await healthy(resident);
  await next(resident);
  await healthy(resident);
  await next(resident);
  // Por padrão os moradores também veem; desmarcar restringe ao link.
  await expect(resident.getByText("Quem tem o link e moradores")).toBeVisible();
  await next(resident, "Voltar");
  await resident.getByLabel(/Mostrar também aos moradores/).uncheck();
  await next(resident);
  await expect(resident.getByText("Somente quem tem o link")).toBeVisible();
  await healthy(resident);
  await next(resident, "Liberar vaga");
  await expect(resident.getByText("Vaga liberada. Agora envie o link")).toBeVisible();
  await healthy(resident);
  const text = new URL((await resident.getByRole("link", { name: "Compartilhar pelo WhatsApp" }).getAttribute("href"))!).searchParams.get("text")!;
  for (const s of ["VAGAS ONEVOLT", "Vaga: G-025", "Condomínio: Scenario Campolim", start.split("-").reverse().join("/")]) expect(text).toContain(s);
  expect(text).not.toMatch(/Marina|exemplo\.com|101/);
  inviteUrl = /https?:\/\/\S+\/v\/\S+/.exec(text)![0];
  await release("G-025");
  await expect(resident.getByRole("heading", { name: /A partir de quando/ })).toBeVisible();
  await expect(resident.getByRole("alert").filter({ hasText: "já tem uma liberação nesse período" })).toBeVisible();
});

test("visitante confirma sem criar conta e o link não aceita uma segunda pessoa", async ({ browser }) => {
  await visitor.goto(inviteUrl);
  await showsCondoLogo(visitor);
  await expect(visitor.getByRole("heading", { name: "A vaga G-025 foi liberada para você" })).toBeVisible();
  await next(visitor, "Como funciona");
  await expect(visitor.getByRole("heading", { name: "Informações da vaga" })).toBeVisible();
  await skipTour(visitor);
  await expect(visitor.getByText("Marina")).toHaveCount(0);
  await expect(visitor.getByRole("region", { name: "Linha do tempo da vaga" }).locator("[data-part=available]").first()).toBeVisible();
  await healthy(visitor);
  const other = await (await browser.newContext()).newPage();
  await other.goto(inviteUrl);
  for (const [p, name, contact] of [[visitor, "Caio Mendes", "caio@exemplo.com"], [other, "Outra Pessoa", "15 98888-7777"]] as const) {
    await next(p, "Quero usar");
    await p.getByLabel("Seu nome").fill(name);
    await p.getByLabel("WhatsApp ou e-mail").fill(contact);
  }
  await visitor.getByLabel(/receber os avisos/).check();
  await healthy(visitor);
  for (const p of [visitor, other]) await next(p);
  await expect(visitor.getByText("Estacione de ré")).toBeVisible();
  await healthy(visitor);
  await visitor.getByRole("button", { name: "Confirmar utilização" }).click();
  await expect(visitor.getByText("É preciso aceitar para continuar")).toBeVisible();
  await visitor.getByLabel(/Li e aceito/).check();
  await visitor.getByRole("button", { name: "Confirmar utilização" }).click();
  await expect(visitor.getByRole("heading", { name: "Reserva confirmada", level: 1 })).toBeVisible();
  reservationUrl = visitor.url().split("?")[0]!;
  // Depois de confirmar: o carro vai da rua até a vaga, com o caminho também em texto.
  const guide = visitor.getByRole("region", { name: "Como chegar" });
  await expect(guide.getByText("A vaga G-025 fica à sua esquerda.").last()).toBeVisible();
  await guide.getByRole("button", { name: "Pausar" }).click();
  await expect(guide.getByRole("button", { name: "Continuar" })).toBeVisible();
  await healthy(visitor);
  const whats = new URL((await guide.getByRole("link", { name: "Enviar caminho pelo WhatsApp" }).getAttribute("href"))!).searchParams.get("text")!;
  routeUrl = /https?:\/\/\S+\/chegar\/\S+/.exec(whats)![0];
  expect(whats).not.toContain("/r/");
  const friend = await (await browser.newContext()).newPage();
  await friend.goto(routeUrl);
  await expect(friend.getByRole("heading", { name: "Como chegar à vaga G-025" })).toBeVisible();
  await expect(friend.getByText(/Caio|Marina|Cancelar reserva/)).toHaveCount(0);
  await expect(friend.getByRole("button", { name: "Ver de novo" })).toBeVisible({ timeout: 40_000 });
  await healthy(friend);
  await friend.emulateMedia({ reducedMotion: "reduce" });
  await friend.reload();
  await expect(friend.getByRole("img", { name: /caminho desde a rua/ })).toBeVisible();
  await expect(friend.locator("canvas")).toHaveCount(0);
  await friend.context().close();
  await healthy(visitor);
  await other.getByLabel(/Li e aceito/).check();
  await other.getByRole("button", { name: "Confirmar utilização" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "reservada por outra pessoa" })).toBeVisible();
  await other.reload();
  await expect(other.getByText("Esta vaga já foi reservada")).toBeVisible();
  await other.context().close();
  await mail("caio@exemplo.com", (m) => m.subject.includes("Reserva confirmada"));
});

test("calendário traz o período reservado e os lembretes", async () => {
  const token = reservationUrl.split("/").at(-1)!;
  const res = await visitor.request.get(`/api/calendario/${token}?baixar=1`);
  expect(res.headers()["content-type"]).toContain("text/calendar");
  expect(res.headers()["content-disposition"]).toContain("attachment");
  const ics = await res.text(), google = new URL((await visitor.getByRole("link", { name: "Adicionar ao Google Calendar" }).getAttribute("href"))!);
  const [from, to] = google.searchParams.get("dates")!.split("/");
  expect(ics).toContain(`DTSTART:${from}`); expect(ics).toContain(`DTEND:${to}`);
  expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2);
  expect((await visitor.request.get("/api/calendario/token-falso")).status()).toBe(404);
});

test("morador vê a reserva, consulta o contato e isso fica na auditoria", async () => {
  await resident.goto("/app/notificacoes");
  await resident.getByRole("link", { name: /Vaga G-025 reservada/ }).click();
  await expect(resident.getByText("Caio Mendes")).toBeVisible();
  await expect(resident.getByText("caio@exemplo.com")).toHaveCount(0);
  await resident.getByRole("button", { name: "Ver contato" }).click();
  await expect(resident.getByText("caio@exemplo.com")).toBeVisible();
  await root.goto("/admin/auditoria");
  await expect(root.getByText("consultar contato").first()).toBeVisible();
  await healthy(root);
});

test("após o término, a rotina encerra e os dois avaliam uma única vez", async () => {
  const pool = new Pool({ connectionString: E2E_DB });
  await pool.query("update releases set starts_at = starts_at - interval '10 hours', ends_at = ends_at - interval '10 hours'");
  await pool.query("update reservations set starts_at = starts_at - interval '10 hours', ends_at = ends_at - interval '10 hours'");
  await pool.end();
  expect((await visitor.request.get("/api/cron/tick")).status()).toBe(401);
  expect((await visitor.request.get("/api/cron/tick", { headers: { authorization: "Bearer cron-de-teste" } })).status()).toBe(200);
  await visitor.goto(routeUrl);
  await expect(visitor.getByText("Este caminho não vale mais")).toBeVisible();
  await visitor.goto(reservationUrl);
  await showsCondoLogo(visitor);
  await expect(visitor.getByRole("heading", { name: "Como foi sua experiência?" })).toBeVisible();
  await healthy(visitor);
  await visitor.getByRole("button", { name: "Avaliar depois" }).click();
  await expect(visitor.locator("dialog[open]")).toHaveCount(0);
  await visitor.reload(); await visitor.waitForTimeout(900);
  await expect(visitor.locator("dialog[open]")).toHaveCount(0);
  await visitor.getByRole("button", { name: "Avaliar utilização" }).click();
  await visitor.getByRole("radio", { name: "5 estrelas" }).check({ force: true });
  await visitor.getByLabel(/Conte o que achou/).fill("Vaga fácil de achar.");
  await visitor.getByRole("button", { name: "Enviar avaliação" }).click();
  await expect(visitor.getByText("sua avaliação foi registrada")).toBeVisible();
  await resident.goto("/app/avaliacoes");
  await expect(resident.getByRole("heading", { name: "Como foi sua experiência?" })).toBeVisible();
  await resident.getByRole("radio", { name: "4 estrelas" }).check({ force: true });
  await resident.getByRole("button", { name: "Enviar avaliação" }).click();
  await expect(resident.getByText("Vaga fácil de achar.")).toBeVisible();
  await expect(resident.getByText("Esperando sua avaliação")).toHaveCount(0);
  await root.goto("/admin/avaliacoes");
  await expect(root.getByText("4,5")).toBeVisible();
  await expect(root.getByText("Caio")).toHaveCount(0);
});

test("cancelamento pelo visitante devolve a vaga e avisa o morador", async () => {
  await release("G-025");
  await expect(resident.getByText("Vaga liberada. Agora envie o link")).toBeVisible();
  const text = new URL((await resident.getByRole("link", { name: "Compartilhar pelo WhatsApp" }).getAttribute("href"))!).searchParams.get("text")!;
  await visitor.goto(/https?:\/\/\S+\/v\/\S+/.exec(text)![0]);
  await next(visitor, "Quero usar");
  await visitor.getByLabel("Seu nome").fill("Caio Mendes");
  await visitor.getByLabel("WhatsApp ou e-mail").fill("123");
  await next(visitor);
  await visitor.getByLabel(/Li e aceito/).check();
  await next(visitor, "Confirmar utilização");
  await expect(visitor.getByText("Informe um WhatsApp com DDD")).toBeVisible();
  await visitor.getByLabel("WhatsApp ou e-mail").fill("15 98888-7777");
  await next(visitor);
  await visitor.getByLabel(/Li e aceito/).check();
  await visitor.getByRole("button", { name: "Confirmar utilização" }).click();
  await visitor.getByRole("button", { name: "Cancelar reserva" }).click();
  await expect(visitor.getByRole("heading", { name: "Reserva cancelada" })).toBeVisible();
  await resident.goto("/app/notificacoes");
  await expect(resident.getByText("Reserva da vaga G-025 cancelada")).toBeVisible();
  await resident.goto("/app");
  await expect(resident.getByText("Aguardando confirmação")).toBeVisible();
});

test("morador da mesma unidade altera a liberação do outro, e um vizinho a reserva", async ({ browser }) => {
  const pool = new Pool({ connectionString: E2E_DB });
  for (const [name, email, apt] of [["João Prado", "joao@exemplo.com", "101"], ["Lia Souza", "lia@exemplo.com", "102"]]) {
    const { rows: [u] } = await pool.query("insert into users (name, email, password_hash) select $1, $2, password_hash from users where email = 'marina@exemplo.com' returning id", [name, email]);
    await pool.query("insert into memberships (user_id, condominium_id, apartment_id, status) select $1, condominium_id, id, 'active' from apartments where number = $2", [u.id, apt]);
    await pool.query("insert into user_roles (user_id, role_id, condominium_id) select $1, r.id, c.id from roles r, condominiums c where r.key = 'morador'", [u.id]);
    await pool.query("insert into onboarding (user_id, profile) values ($1, 'morador')", [u.id]);
  }
  await pool.query("update apartments set spot_count = 0 where number = '102'");
  await pool.end();
  const login = async (email: string) => {
    const p = await (await browser.newContext()).newPage();
    await p.goto("/entrar");
    await p.getByLabel("E-mail").fill(email);
    await p.getByLabel("Senha", { exact: true }).fill(PASS);
    await p.getByRole("button", { name: "Entrar" }).click();
    await expect(p).toHaveURL(/\/app$/);
    return p;
  };
  await release("G-030", true);
  await expect(resident.getByText("Vaga liberada. Agora envie o link")).toBeVisible();
  const [joao, lia] = await Promise.all([login("joao@exemplo.com"), login("lia@exemplo.com")]);

  await joao.goto("/app/vagas");
  await expect(joao.getByText("Compartilhada com Marina Prado, do mesmo apartamento.")).toHaveCount(3);
  await healthy(joao);
  await joao.locator("li", { hasText: "G-030" }).getByRole("link", { name: "Abrir" }).click();
  await expect(joao.getByText("Liberada por", { exact: true })).toBeVisible();
  await joao.getByRole("link", { name: "Alterar" }).click();
  await next(joao); await next(joao, "2 horas"); await next(joao);
  await joao.getByLabel("Orientações para quem vai usar").fill("Entrada pelo portão azul.");
  await next(joao);
  await expect(joao.getByText("2 horas", { exact: true }).last()).toBeVisible();
  await healthy(joao);
  await next(joao, "Salvar alterações");
  await expect(joao.getByText("Alterações salvas.")).toBeVisible();
  await healthy(joao);
  await resident.goto("/app/notificacoes");
  await expect(resident.getByText("João Prado alterou a liberação da vaga G-030")).toBeVisible();

  await lia.goto("/app/disponiveis");
  await healthy(lia);
  await lia.getByRole("link", { name: "Usar esta vaga" }).click();
  await expect(lia.getByText("Entrada pelo portão azul.")).toBeVisible();
  await healthy(lia);
  await next(lia, "Quero usar");
  await lia.getByLabel(/Li e aceito/).check();
  await next(lia, "Confirmar utilização");
  await expect(lia.getByRole("heading", { name: "Reserva confirmada", level: 1 })).toBeVisible();

  // Uma vaga por pessoa: a segunda, no mesmo período, não é oferecida a quem já reservou.
  await release("G-064", true);
  await expect(resident.getByText("Vaga liberada. Agora envie o link")).toBeVisible();
  const second = resident.url().split("/liberacoes/")[1]!.split("?")[0]!;
  await lia.goto("/app/disponiveis");
  await expect(lia.getByText("Você já tem uma vaga reservada neste período.")).toBeVisible();
  await expect(lia.getByRole("link", { name: "Usar esta vaga" })).toHaveCount(0);
  await healthy(lia);
  await lia.goto(`/app/disponiveis/${second}`);
  await expect(lia.getByText("Cada pessoa pode usar uma vaga por vez.")).toBeVisible();
  await healthy(lia);

  // Com reserva, só as orientações mudam.
  await joao.getByRole("link", { name: "Alterar" }).click();
  await expect(joao.getByText(/Alguém já reservou/)).toBeVisible();

  // Pedir vínculo com outra unidade: uma pergunta por tela.
  const extra = new Pool({ connectionString: E2E_DB });
  await extra.query("with b as (insert into blocks (condominium_id, name) select id, 'Anexo' from condominiums returning id, condominium_id) insert into apartments (condominium_id, block_id, number) select condominium_id, id, '11' from b");
  await extra.end();
  await lia.goto("/app/conta");
  await lia.getByRole("link", { name: "Pedir vínculo com outra unidade" }).click();
  await expect(lia.getByRole("heading", { name: "Qual é o bloco?" })).toBeVisible();
  await next(lia);
  await expect(lia.getByRole("alert").filter({ hasText: "Escolha o bloco" })).toBeVisible();
  await lia.locator("label", { hasText: "Anexo" }).click();
  await healthy(lia);
  await next(lia);
  await lia.getByLabel("Número do apartamento").fill("99");
  await next(lia);
  await expect(lia.getByRole("heading", { name: "Está tudo certo?" })).toBeVisible();
  await healthy(lia);
  await next(lia, "Enviar pedido");
  await expect(lia.getByRole("heading", { name: "Qual é o apartamento?" })).toBeVisible();
  await expect(lia.getByRole("alert").filter({ hasText: "não localizado" })).toBeVisible();
  await lia.getByLabel("Número do apartamento").fill("11");
  await healthy(lia);
  await next(lia);
  await next(lia, "Enviar pedido");
  await expect(lia.getByText("Pedido enviado.")).toBeVisible();
  await expect(lia.locator("li", { hasText: "Anexo, apto 11" })).toContainText("Aguardando");
  await Promise.all([joao, lia].map((p) => p.context().close()));
});

test("altera permissões e o servidor passa a recusar na hora", async () => {
  await root.goto("/admin/permissoes");
  await root.getByRole("link", { name: "Morador", exact: true }).click();
  await expect(root).toHaveURL(/perfil=/);
  const box = root.getByLabel("Criar das próprias vagas");
  await expect(box).toBeChecked();
  await box.uncheck();
  await root.getByRole("button", { name: "Salvar permissões" }).click();
  await expect(root.getByText("Permissões salvas.")).toBeVisible();
  await resident.goto("/app/vagas/liberar");
  await expect(resident.getByText("Você não tem vagas para liberar")).toBeVisible();
  await box.check();
  await root.getByRole("button", { name: "Salvar permissões" }).click();
});

test("todas as páginas abrem íntegras no celular e no computador", async () => {
  test.setTimeout(120_000);
  const admin = ["", "/usuarios", "/perfis", "/permissoes", "/condominios", "/blocos", "/apartamentos", "/vagas", "/reservas", "/avaliacoes", "/relatorios", "/configuracoes", "/auditoria", "/lgpd"].map((p) => `/admin${p}`);
  const app = ["", "/vagas", "/disponiveis", "/reservas", "/historico", "/avaliacoes", "/notificacoes", "/conta"].map((p) => `/app${p}`);
  const visit = async (page: Page, paths: string[]) => { for (const p of paths) { expect((await page.goto(p))!.status(), p).toBe(200); await healthy(page); } };
  await Promise.all([visit(root, admin), visit(resident, app)]);
  await root.setViewportSize({ width: 1366, height: 800 }); await resident.setViewportSize({ width: 820, height: 1180 });
  await Promise.all([visit(root, admin), visit(resident, app)]);
});

test("recupera a senha, sai e volta a entrar", async () => {
  await resident.setViewportSize({ width: 412, height: 839 });
  await resident.goto("/app");
  await resident.getByRole("button", { name: "Sair" }).click();
  await expect(resident).toHaveURL(/entrar/);
  await resident.goto("/app");
  await expect(resident).toHaveURL(/entrar/);
  await resident.getByRole("link", { name: "Esqueci minha senha" }).click();
  await expect(resident.getByRole("heading", { name: "Criar nova senha" })).toBeVisible();
  await resident.getByLabel("E-mail").fill("marina@exemplo.com");
  await resident.getByRole("button", { name: "Receber código" }).click();
  await expect(resident).toHaveURL(/redefinir/);
  await resident.getByLabel("Código de 6 números").fill((await mail("marina@exemplo.com", (m) => m.subject.includes("código") && m.code)).code!);
  await resident.getByLabel("Nova senha", { exact: true }).fill("Outra#Senha2027");
  await resident.getByLabel("Confirmar nova senha").fill("Outra#Senha2027");
  await resident.getByRole("button", { name: "Salvar nova senha" }).click();
  await expect(resident.getByText("Senha criada")).toBeVisible();
  await resident.getByLabel("E-mail").fill("marina@exemplo.com");
  await resident.getByLabel("Senha", { exact: true }).fill("Outra#Senha2027");
  await resident.getByLabel(/Permanecer conectado/).check();
  await resident.getByRole("button", { name: "Entrar" }).click();
  await expect(resident).toHaveURL(/\/app$/);
  const cookie = (await resident.context().cookies()).find((c) => c.name.includes("vc_session"))!;
  expect(cookie.httpOnly).toBe(true); expect(cookie.sameSite).toBe("Lax"); expect(cookie.expires).toBeGreaterThan(Date.now() / 1000 + 86_400 * 29);
});

test("nenhum erro de script ou violação de CSP durante a jornada", () => { expect(errors).toEqual([]); });
