// Fotografia do comportamento: arranca o servidor de uma árvore de código (--root) sobre uma CÓPIA
// de uma pasta de dados e grava as respostas das rotas de leitura e o HTML de cada página.
// Serve para provar que uma refatoração não muda nada: fotografia antes, fotografia depois,
// `node tools/compare-snapshots.mjs antes.json depois.json`. Fica fora da suite.
//
// Uso: node tools/snapshot-behaviour.mjs --root <árvore> (--data <pasta> | --demo) --out <ficheiro.json>
//   --root  árvore com app/server.mjs e public/ (por omissão, esta)
//   --data  pasta com stand-logistics.db (nunca é escrita; trabalha-se numa cópia)
//   --demo  começa numa base vazia e semeia com seedDemoFair
// O Playwright é o deste repositório (resolvido a partir de tools/).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { freePort } from './lib/spawn-server.mjs';
import { copyRealDb } from './lib/real-copy.mjs';
import { DB_FILE } from './lib/real-data-dir.mjs';
import { hashPassword } from '../app/security.mjs';
import { apiClient } from '../tests/e2e/helpers/session.mjs';

const here = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const root = path.resolve(opt('--root') || here);
const dataArg = opt('--data');
const out = opt('--out');
const demo = args.includes('--demo');
if (!out || (!dataArg && !demo)) {
  console.error(
    'Uso: node tools/snapshot-behaviour.mjs --root <árvore> (--data <pasta> | --demo) --out <ficheiro.json>',
  );
  process.exit(2);
}

const API_ROUTES = [
  '/money/overview',
  '/areas/overview',
  '/operations/command-center',
  '/operations/today',
  '/operations/snapshot',
  '/procurement/overview',
  '/dashboard',
  '/analytics',
  '/data-health',
  '/automations/status',
];
const ADMIN = { email: 'snapshot@stand.local', password: 'Snapshot-Pass-2026' };

function dirSize(dir) {
  let total = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    total += e.isDirectory() ? dirSize(p) : fs.statSync(p).size;
  }
  return total;
}

// Cópia de trabalho da pasta de dados (a original nunca é aberta para escrita).
async function prepareWork() {
  if (demo) {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-snap-'));
    return { work, dataDir: path.join(work, 'data'), seeded: false };
  }
  const { work, copyDir } = await copyRealDb(path.resolve(dataArg), 'sl-snap-');
  const files = path.join(path.resolve(dataArg), 'files');
  if (fs.existsSync(files) && dirSize(files) < 50 * 1024 * 1024)
    fs.cpSync(files, path.join(copyDir, 'files'), { recursive: true });
  // Administrador de fotografia com id/email/password fixos (a fotografia não pode depender de acasos).
  const db = new DatabaseSync(path.toNamespacedPath(path.join(copyDir, DB_FILE)));
  const t = '2026-01-01T00:00:00.000Z';
  db.prepare('DELETE FROM users WHERE id=?').run('usr_snapshot');
  db.prepare(
    'INSERT INTO users(id,email,display_name,role,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
  ).run('usr_snapshot', ADMIN.email, 'Snapshot', 'admin', hashPassword(ADMIN.password), t, t);
  db.close();
  return { work, dataDir: copyDir, seeded: true };
}

async function startServerFromRoot({ work, dataDir }) {
  const port = await freePort();
  const loginFile = path.join(work, 'login.txt');
  const child = spawn(
    process.execPath,
    ['--import', pathToFileURL(path.join(here, 'tools/lib/fake-clock.mjs')).href, 'app/server.mjs'],
    {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        NODE_NO_WARNINGS: '1',
        STAND_PORT: String(port),
        STAND_HOST: '127.0.0.1',
        STAND_DATA_DIR: dataDir,
        STAND_BACKUP_DIR: path.join(work, 'backups'),
        STAND_LOGIN_FILE: loginFile,
        STAND_DISABLE_EXTERNAL_BACKUP: '1',
        STAND_TEST_AUTOCREATE_ADMIN: '1',
      },
    },
  );
  let logs = '';
  child.stdout.on('data', (d) => (logs += d));
  child.stderr.on('data', (d) => (logs += d));
  const baseUrl = `http://127.0.0.1:${port}`;
  const apiUrl = `${baseUrl}/api`;
  for (let i = 0; ; i++) {
    if (child.exitCode !== null) throw Error(`O servidor terminou ao arrancar:\n${logs}`);
    try {
      if ((await fetch(`${apiUrl}/health`)).ok) break;
    } catch {}
    if (i >= 300) {
      child.kill();
      throw Error(`O servidor não respondeu em 30 s:\n${logs}`);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  let login = ADMIN;
  if (demo) {
    const txt = fs.readFileSync(loginFile, 'utf8');
    login = { email: txt.match(/Email: (.+)/)[1].trim(), password: txt.match(/Password: (.+)/)[1].trim() };
  }
  const exited = new Promise((resolve) => child.once('exit', resolve));
  return {
    baseUrl,
    apiUrl,
    login,
    async stop() {
      if (child.exitCode === null) {
        child.kill();
        await exited;
      }
    },
  };
}

// Espera que a vista deixe de mudar: rede parada e o HTML do contentor igual em leituras seguidas.
async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  // Páginas pesadas mostram um indicador de carregamento antes do conteúdo.
  await page
    .locator('#view .loading-state')
    .first()
    .waitFor({ state: 'detached', timeout: 120000 })
    .catch(() => {});
  let last = null;
  let same = 0;
  for (let i = 0; i < 1200 && same < 15; i++) {
    const html = await page.locator('#view').innerHTML();
    // O resumo "Por feira" é preenchido por um pedido à parte (até 30 s à espera, em bases grandes).
    const pendingOverview = i < 300 && html.includes('id="areaOverviewHost"></div>');
    const ready = html.trim() !== '' && !html.includes('class="loading-state"') && !pendingOverview;
    same = ready && html === last ? same + 1 : 0;
    last = html;
    await page.waitForTimeout(100);
  }
}

async function snapshotPages(server, token, pages, pageErrors) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    return await snapshotWith(browser, server, token, pages, pageErrors);
  } finally {
    await browser.close();
  }
}

async function snapshotWith(browser, server, token, pages, pageErrors) {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    locale: 'pt-PT',
    timezoneId: 'Europe/Lisbon',
  });
  await context.addInitScript((t) => localStorage.setItem('slLiteToken', t), token);
  const page = await context.newPage();
  const errors = [];
  let currentKey = 'load';
  page.on('pageerror', (e) => {
    const msg = String(e?.message || e);
    errors.push(msg);
    (pageErrors[currentKey] ||= []).push(msg);
  });
  await page.goto(server.baseUrl + '/');
  await page.locator('#nav').waitFor({ state: 'visible' });
  await settle(page);
  const navPages = await page
    .locator('#nav button[data-page]')
    .evaluateAll((els) => els.map((e) => e.dataset.page));
  for (const name of navPages) {
    currentKey = `page:${name}`;
    await page.locator(`#nav [data-page="${name}"]`).click();
    await settle(page);
    pages[`page:${name}`] = await page.locator('#view').innerHTML();
  }
  // As 3 primeiras feiras, pela ordem da lista de Feiras (estado "Todas").
  await page.locator('#nav [data-page="fairs"]').click();
  await settle(page);
  await page.locator('#fairState').selectOption('all');
  await settle(page);
  const fairIds = [
    ...new Set(
      await page.locator('#view [data-open-fair]').evaluateAll((els) => els.map((e) => e.dataset.openFair)),
    ),
  ].slice(0, 3);
  for (const [n, id] of fairIds.entries()) {
    currentKey = `fair${n + 1}`;
    await page.locator('#nav [data-page="fairs"]').click();
    await settle(page);
    await page.locator('#fairState').selectOption('all');
    await settle(page);
    await page.locator(`#view [data-open-fair="${id}"]`).first().click();
    await page.locator('.fair-page .fair-tabs').waitFor();
    await settle(page);
    const tabs = await page
      .locator('.fair-tabs [data-fair-tab]')
      .evaluateAll((els) => els.map((e) => e.dataset.fairTab));
    for (const tab of tabs) {
      currentKey = `fair${n + 1}:${tab}`;
      await page.locator(`.fair-tabs [data-fair-tab="${tab}"]`).click();
      await page.locator(`.fair-page[data-tab="${tab}"]`).waitFor({ state: 'attached' });
      await settle(page);
      pages[`fair${n + 1}:${tab}`] = await page.locator('#view').innerHTML();
    }
  }
  return { fairIds, errors };
}

const prep = await prepareWork();
let server;
try {
  server = await startServerFromRoot(prep);
  const client = await apiClient({ apiUrl: server.apiUrl, login: server.login });
  if (demo) {
    // Ids determinísticos na semente (as fixtures usam Date.now); as datas continuam a vir do dia de hoje.
    const realNow = Date.now;
    Date.now = () => 1790000000000;
    try {
      const { seedDemoFair } = await import('../tests/e2e/helpers/demo-fair.mjs');
      await seedDemoFair(client);
    } finally {
      Date.now = realNow;
    }
  }
  const api = {};
  const pages = {};
  const pageErrors = {};
  const { fairIds, errors } = await snapshotPages(server, client.token, pages, pageErrors);
  const fairs = (await client.call('/records/fair?archived=all')).items || [];
  const terms = fairIds.map((id) => fairs.find((f) => String(f.id) === String(id))?.name).filter(Boolean);
  const routes = [...API_ROUTES, ...terms.map((q) => `/search?q=${encodeURIComponent(q)}`)];
  for (const route of routes) {
    try {
      api[route] = await client.call(route);
    } catch (e) {
      api[route] = { __error: String(e?.message || e) };
    }
  }
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(path.resolve(out), JSON.stringify({ api, pages, pageErrors }, null, 1));
  console.log(`Fotografia: ${Object.keys(api).length} rotas, ${Object.keys(pages).length} páginas -> ${out}`);
  if (errors.length)
    console.log(`Erros de página no browser (${errors.length}): ${errors.slice(0, 3).join(' | ')}`);
} finally {
  await server?.stop();
  fs.rmSync(prep.work, { recursive: true, force: true });
}
