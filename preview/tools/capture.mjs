// Captura real do app: build de produção + `next start` sobre uma CÓPIA temporária do banco,
// Playwright navegando e tirando screenshots 1200×720. Saída: .capture/*.png + scenes.json
// + validation.json. O banco real (data/carteira.db) nunca é aberto para escrita.
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const tools = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(tools, "../..");
const output = path.join(tools, ".capture");
const realDb = path.join(root, "data/carteira.db");
if (!existsSync(realDb)) throw new Error("data/carteira.db não existe: rode `npm run setup` e `npm run ingest -- full` antes.");

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const runtime = await mkdtemp(path.join(process.env.PREVIEW_TMP ?? tmpdir(), "preview-"));

// 1. Cópia isolada do banco (o app pode gravar nela à vontade).
const Database = createRequire(path.join(root, "package.json"))("better-sqlite3");
const countTx = (file) => { const db = new Database(file, { readonly: true }); try { return db.prepare("select count(*) c from \"Transaction\"").get().c; } finally { db.close(); } };
const realBefore = countTx(realDb);
const tempDb = path.join(runtime, "carteira.db");
{ const db = new Database(realDb, { readonly: true }); await db.backup(tempDb); db.close(); }

// 2. Porta livre e processos
const freePort = () => new Promise((resolve, reject) => {
  const s = createServer();
  s.on("error", reject);
  s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
});
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const env = { ...process.env, DATABASE_URL: `file:${tempDb}`, NEXT_TELEMETRY_DISABLED: "1", PORT: String(port) };
const children = [];
function run(name, args, { wait = false } = {}) {
  const child = spawn(process.execPath, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  if (!wait) return child;
  return new Promise((resolve, reject) => child.on("exit", (code) => (code ? reject(new Error(`${name} falhou:\n${log.slice(-3000)}`)) : resolve())));
}
async function ready(url, ms = 60000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { if ((await fetch(url)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`timeout esperando ${url}`);
}
const next = path.join(root, "node_modules/next/dist/bin/next");
if (!process.env.SKIP_BUILD) { console.log("build de produção…"); await run("next build", [next, "build"], { wait: true }); }
run("next start", [next, "start", "-H", "127.0.0.1", "-p", String(port)]);
await ready(base);

// 3. Playwright
const LABELS = {
  visao: ["01 / VISÃO GERAL", "A carteira inteira em um relance.", "Carteira perene contra o preço-teto, ideias fora da carteira e próximos proventos."],
  oportunidades: ["02 / OPORTUNIDADES", "Toda a B3 contra o preço-teto.", "Busca, filtros BESST e abaixo do teto, score explicado e colunas sob medida."],
  acao: ["03 / AÇÃO", "Cada ação explicada, número a número.", "Preço-teto, avisos, score por componente, fundamentos da CVM e proventos."],
  carteira: ["04 / CARTEIRA PERENE", "A carteira perene, setor a setor.", "Alocação-alvo, peso por ação, sinal contra o teto e tese de cada papel."],
  investimentos: ["05 / MEUS INVESTIMENTOS", "Compras registradas, renda calculada.", "Uma compra real de TAEE11 gravada no banco temporário e a posição recalculada."],
  aporte: ["06 / APORTE DO MÊS", "Quanto comprar de cada ação neste mês.", "Só papéis abaixo do teto, priorizando quem está mais longe do peso-alvo."],
  simulador: ["07 / SIMULADOR", "A bola de neve dos dividendos.", "Patrimônio e renda mensal projetados, e o ano em que a meta é atingida."],
  calendario: ["08 / CALENDÁRIO", "Datas-com e pagamentos, mês a mês.", "Proventos anunciados da carteira e do radar, com filtros por lista e tipo."],
  config: ["09 / CONFIGURAÇÕES", "Uma estratégia, do seu jeito.", "Perfis de preço-teto, setores perenes BESST, yield por setor e pesos do score."],
};
const NOTE = "Captura real da aplicação • Next.js + SQLite (cópia temporária) • execução local";

const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1200, height: 720 }, deviceScaleFactor: 1, locale: "pt-BR", timezoneId: "America/Sao_Paulo", reducedMotion: "reduce", colorScheme: "light" });
await page.addInitScript(() => { if (!sessionStorage.getItem("__preview")) { localStorage.setItem("theme", "light"); sessionStorage.setItem("__preview", "1"); } });
const browserErrors = [];
page.on("pageerror", (e) => browserErrors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") browserErrors.push(m.text()); });

const scenes = [];
const checks = [];
let last = { x: 900, y: 420 };
const settle = async (ms = 450) => { await page.waitForLoadState("networkidle").catch(() => {}); await page.waitForTimeout(ms); };
function check(step, passed, detail = "") { checks.push({ step, passed: Boolean(passed), detail }); if (!passed) console.error("FALHOU:", step, detail); }

async function shot(section, seconds, { target, clicked = false, note, overview = true } = {}) {
  let pointer = null;
  if (target) {
    const box = "x" in target && !("boundingBox" in target) ? target : await target.boundingBox();
    pointer = { x: Math.round(box.x + (box.width ?? 0) / 2), y: Math.round(box.y + (box.height ?? 0) / 2), clicked };
    last = { x: pointer.x, y: pointer.y };
  } else {
    pointer = { ...last, clicked: false };
  }
  const name = `${String(scenes.length).padStart(3, "0")}-${section}.png`;
  await page.screenshot({ path: path.join(output, name) });
  scenes.push({ image: name, section, seconds, route: new URL(page.url()).pathname, labels: LABELS[section], pointer, note: note ?? NOTE, overview });
}
async function click(section, seconds, locator, opts = {}) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  await locator.click();
  await settle(opts.wait ?? 450);
  await shot(section, seconds, { target: box, clicked: true, ...opts });
}
async function scroll(section, seconds, dy, opts = {}) {
  await page.mouse.move(last.x, last.y);
  await page.mouse.wheel(0, dy);
  await page.waitForTimeout(500);
  await shot(section, seconds, opts);
}
async function typeInto(section, seconds, locator, text, opts = {}) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  await locator.click();
  await locator.selectText();
  await locator.pressSequentially(text, { delay: 30 });
  await settle(opts.wait ?? 500);
  await shot(section, seconds, { target: box, clicked: true, ...opts });
}
const tab = (name) => page.getByRole("navigation").getByRole("link", { name, exact: true });
const text = async () => page.locator("main").innerText();

try {
  // 01 Visão geral
  await page.goto(base + "/");
  await settle(900);
  await shot("visao", 2.4);
  check("visão geral carrega a carteira", /Carteira perene vs\. preço-teto/.test(await text()));
  await scroll("visao", 1.8, 560);
  await scroll("visao", 1.8, 560, { overview: false });
  await page.evaluate(() => scrollTo(0, 0));
  await click("visao", 1.2, page.getByRole("button", { name: "Tema" }));
  await click("visao", 2.2, page.getByRole("menuitemradio", { name: "Escuro" }));
  check("tema escuro aplicado", await page.evaluate(() => document.documentElement.classList.contains("dark")));
  await page.keyboard.press("Escape");
  await click("visao", 1.0, page.getByRole("button", { name: "Tema" }), { overview: false });
  await click("visao", 1.4, page.getByRole("menuitemradio", { name: "Claro" }), { overview: false });
  await page.keyboard.press("Escape");
  if (await page.evaluate(() => document.documentElement.classList.contains("dark"))) {
    await page.evaluate(() => { localStorage.setItem("theme", "light"); document.documentElement.classList.remove("dark"); });
  }

  // 02 Oportunidades
  await click("oportunidades", 2.0, tab("Oportunidades"), { wait: 900 });
  check("oportunidades lista a B3", /de \d+ ações/.test(await text()));
  await click("oportunidades", 1.4, page.getByRole("button", { name: "Só BESST" }));
  await click("oportunidades", 1.8, page.getByRole("button", { name: "Abaixo do teto" }));
  check("filtros aplicados", /Limpar/.test(await text()));
  const badge = page.locator("tbody tr").first().locator("span.min-w-10");
  await badge.hover();
  await page.waitForTimeout(700);
  await shot("oportunidades", 2.6, { target: badge });
  await click("oportunidades", 1.8, page.locator("thead button", { hasText: "DY 12m" }), { overview: false });
  await click("oportunidades", 2.0, page.getByRole("button", { name: "Colunas" }));
  await page.keyboard.press("Escape");
  await typeInto("oportunidades", 1.8, page.getByRole("textbox", { name: "Buscar" }), "TAEE11");

  // 03 Ação
  await click("acao", 2.4, page.locator('a[href="/acao/TAEE11"]').first(), { wait: 1200 });
  check("página da TAEE11", /TAEE11/.test(await text()) && /teto/i.test(await text()));
  await scroll("acao", 1.8, 520);
  await scroll("acao", 1.8, 560);
  const bars = page.locator(".recharts-bar-rectangle");
  if (await bars.count()) {
    const bar = bars.nth(Math.max(0, (await bars.count()) - 3));
    await bar.scrollIntoViewIfNeeded();
    await bar.hover();
    await page.waitForTimeout(600);
    await shot("acao", 2.2, { target: bar });
  }
  await scroll("acao", 1.8, 620, { overview: false });
  await scroll("acao", 1.8, 640, { overview: false });

  // 04 Carteira
  await click("carteira", 2.2, tab("Carteira perene"), { wait: 900 });
  await scroll("carteira", 1.8, 420);
  await click("carteira", 1.8, page.getByRole("combobox", { name: /Divisão do peso/ }).first());
  await page.keyboard.press("Escape");
  await click("carteira", 1.2, page.getByRole("button", { name: /^Ações para/ }).first(), { overview: false });
  const move = page.getByRole("menuitem", { name: "Mudar de setor" });
  await move.hover();
  await page.waitForTimeout(500);
  await shot("carteira", 2.0, { target: move });
  check("submenu de setor abre", await page.getByRole("menuitemradio").count() > 0 || await page.getByRole("menuitem").count() > 2);
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await scroll("carteira", 1.8, 700, { overview: false });

  // 05 Meus investimentos: compra real na cópia do banco
  await click("investimentos", 2.0, tab("Meus investimentos"), { wait: 900 });
  await typeInto("investimentos", 1.0, page.locator("#op-data"), "08/12/2026", { overview: false });
  await typeInto("investimentos", 1.0, page.locator("#op-ticker"), "TAEE11", { overview: false });
  await typeInto("investimentos", 1.0, page.locator("#op-qtd"), "100", { overview: false });
  await typeInto("investimentos", 1.4, page.locator("#op-preco"), "38,60");
  await click("investimentos", 2.4, page.getByRole("button", { name: "Registrar operação" }), { wait: 1500, note: "Operação gravada só na cópia temporária do banco • execução local" });
  check("operação registrada", countTx(tempDb) === realBefore + 1, `transações na cópia: ${countTx(tempDb)}`);
  await page.reload(); await settle(900);
  await scroll("investimentos", 2.2, 380, { note: "Posição recalculada a partir da operação gravada • execução local" });
  check("posição de TAEE11 aparece", /TAEE11/.test(await text()));
  await scroll("investimentos", 1.8, 560, { overview: false });

  // 06 Aporte
  await click("aporte", 1.8, tab("Aporte"), { wait: 900 });
  await typeInto("aporte", 2.2, page.locator("#valor-aporte"), "5.000,00", { wait: 900 });
  check("aporte sugere compras", /Compras sugeridas/.test(await text()));
  await scroll("aporte", 2.0, 420);
  await scroll("aporte", 1.6, 480, { overview: false });

  // 07 Simulador
  await click("simulador", 1.6, tab("Simulador"), { wait: 900 });
  await typeInto("simulador", 1.4, page.getByLabel("Aporte mensal", { exact: false }).first(), "2.500");
  await typeInto("simulador", 1.6, page.getByLabel("Horizonte", { exact: false }).first(), "25");
  await scroll("simulador", 2.8, 420);
  check("simulador atinge a meta", /Meta de renda[\s\S]*em 20\d\d/.test(await text()));

  // 08 Calendário
  await click("calendario", 1.8, tab("Calendário"), { wait: 900 });
  await click("calendario", 1.4, page.getByRole("button", { name: "Só data-com" }));
  await click("calendario", 1.4, page.getByRole("button", { name: "Só pagamento" }), { overview: false });
  await click("calendario", 1.2, page.getByRole("button", { name: "Data-com e pagamento" }), { overview: false });
  await scroll("calendario", 1.8, 620);
  check("calendário lista proventos", /Pagamento|Data-com/.test(await text()));

  // 09 Configurações (sliders mexidos, nada salvo)
  await click("config", 1.8, tab("Configurações"), { wait: 900 });
  await click("config", 1.6, page.getByRole("tab", { name: /Conservador/ }), { overview: false });
  await click("config", 1.2, page.getByRole("tab", { name: /Bazin 6%/ }), { overview: false });
  await scroll("config", 1.8, 460);
  await scroll("config", 1.6, 440);
  // Ordem dos sliders na grade: DY médio, Consistência, Payout, ROE, Endividamento, Margem.
  const thumbs = page.locator('[data-slot="slider"] [data-slot="slider-thumb"]');
  await thumbs.nth(2).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(300);
  for (const [index, dx] of [[0, 160], [4, -80]]) {
    const box = await thumbs.nth(index).boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 10 }); await page.mouse.up();
    await page.waitForTimeout(400);
    await shot("config", 1.8, { target: { x: x + dx, y }, clicked: true });
  }
  check("pesos alterados (sem salvar)", !/soma \(100\)/.test(await text()));
} finally {
  await writeFile(path.join(output, "scenes.json"), JSON.stringify(scenes, null, 2));
  await browser.close();
  for (const c of children) c.kill("SIGTERM");
  await rm(runtime, { recursive: true, force: true });
}

const realAfter = countTx(realDb);
check("banco real intocado", realAfter === realBefore, `antes ${realBefore}, depois ${realAfter}`);
const validation = { scenes: scenes.length, browserErrors, checks };
await writeFile(path.join(output, "validation.json"), JSON.stringify(validation, null, 2));
console.log(`${scenes.length} capturas, ${checks.filter((c) => c.passed).length}/${checks.length} verificações, ${browserErrors.length} erros no navegador`);
if (browserErrors.length || checks.some((c) => !c.passed)) process.exit(1);
