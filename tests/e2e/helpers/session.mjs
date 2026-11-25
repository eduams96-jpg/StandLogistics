// Sessão na API e no browser (Playwright) para os testes e2e.
import { startServer } from './server.mjs';

export async function apiClient(server) {
  let token = '';
  async function call(p, opt = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const init = { method: opt.method || 'GET', headers };
    if (opt.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opt.json);
    }
    const r = await fetch(server.apiUrl + p, init);
    let body = {};
    try {
      body = await r.json();
    } catch {}
    if (!r.ok) throw Error(`${init.method} ${p} ${r.status} ${JSON.stringify(body)}`);
    return body;
  }
  token = (await call('/auth/login', { method: 'POST', json: server.login })).token;
  return { call, token };
}

export async function launchChromium() {
  const { chromium } = await import('playwright');
  try {
    return await chromium.launch({ channel: process.env.STAND_TEST_BROWSER_CHANNEL || undefined });
  } catch (error) {
    if (/Executable doesn't exist/i.test(String(error?.message))) {
      throw Error('Chromium do Playwright em falta. Corre: npx playwright install chromium');
    }
    throw error;
  }
}

// Abre a aplicação já com sessão iniciada (token da API no localStorage, como o ecrã de login faz).
export async function openApp(server, { width = 1366, height = 768, token } = {}) {
  const browser = await launchChromium();
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const authToken = token || (await apiClient(server)).token;
  await context.addInitScript((t) => localStorage.setItem('slLiteToken', t), authToken);
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(String(e?.message || e)));
  await page.goto(server.baseUrl + '/');
  await page.locator('#nav').waitFor({ state: 'visible' });
  return { browser, context, page, consoleErrors, close: () => browser.close() };
}

// Vai a uma página do menu lateral e espera que a vista fique estável.
export async function goPage(page, name) {
  await page.locator(`#nav [data-page="${name}"]`).click();
  await page.waitForLoadState('networkidle');
}

// Envolve um teste: servidor próprio, PASS/FAIL e limpeza garantida.
export async function e2e(name, fn) {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  let server;
  const closers = [];
  try {
    server = await startServer({ name: slug });
    const t = {
      server,
      api: await apiClient(server),
      open: async (opts) => {
        const app = await openApp(server, opts);
        closers.push(app.close);
        return app;
      },
    };
    await fn(t);
    console.log(`PASS ${name}`);
  } catch (error) {
    console.log(`FAIL ${name}\n${error?.stack || error}`);
    if (server) console.log(`--- registo do servidor ---\n${server.logs().slice(-3000)}`);
    process.exitCode = 1;
  } finally {
    for (const close of closers) await close().catch(() => {});
    await server?.stop();
  }
}

export function assert(cond, message) {
  if (!cond) throw Error(message);
}

// Abre, a partir do painel "O que falta" da ficha, a pendência com este texto (pelo "→").
export async function openFromStatusPanel(page, texto) {
  const panel = page.locator('#fairStatusPanel');
  await panel.waitFor();
  const all = panel.locator('details.fs-all');
  if (!(await all.evaluate((d) => d.open))) await panel.locator('[data-status-all]').click();
  await panel.locator('.fs-all .fs-item', { hasText: texto }).first().locator('[data-status-go]').click();
}

// Na ficha da Feira, muda para o separador de fase `tab` (orcamentar…fechar, tudo).
export async function showFairTab(page, tab) {
  await page.locator(`.fair-tabs [data-fair-tab="${tab}"]`).click();
  await page.locator(`.fair-page[data-tab="${tab}"]`).waitFor({ state: 'attached' });
}
