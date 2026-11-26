// Arranque do programa Electron (desktop/main.cjs) e ponte do browser (desktop/preload.cjs) com o módulo
// `electron` simulado: uma só instância, janela isolada (contextIsolation, sandbox, sem nodeIntegration), servidor
// local lançado como Node (ELECTRON_RUN_AS_NODE) com os dados fora do programa e o atualizador incluído, e a
// ponte standDesktop. Substitui as verificações de texto de desktop/*.cjs dos antigos upgrade-framework-smoke e
// feedback-round3-v050 (openAttachment).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import Module, { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-desktop-shell-'));

// Objeto que aceita qualquer chamada/propriedade (janelas, sessão, tema…).
const anything = () =>
  new Proxy(function () {}, {
    get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : anything()),
    apply: () => anything(),
    construct: () => anything(),
  });

function loadWithStubs(file, electron, extra = {}) {
  const real = Module._load;
  Module._load = function (request, ...rest) {
    if (request === 'electron') return electron;
    if (extra[request]) return extra[request];
    return real.call(this, request, ...rest);
  };
  try {
    delete require.cache[require.resolve(file)];
    return require(file);
  } finally {
    Module._load = real;
  }
}

const servers = [];
const closeAll = () => Promise.all(servers.map((s) => new Promise((r) => s.close(r))));
try {
  // 1. preload: expõe standDesktop e abre anexos pelo processo principal.
  const exposed = {};
  const invoked = [];
  const mainWorld = [];
  loadWithStubs(path.join(root, 'desktop', 'preload.cjs'), {
    contextBridge: { exposeInMainWorld: (name, api) => (exposed[name] = api) },
    ipcRenderer: { invoke: (...a) => (invoked.push(a), Promise.resolve()) },
    webFrame: { executeJavaScript: (code) => mainWorld.push(code) },
  });
  assert.ok(exposed.standDesktop, 'preload não expõe standDesktop');
  await exposed.standDesktop.openAttachment('http://127.0.0.1:1/api/attachments/download?t=x');
  assert.deepEqual(invoked[0], [
    'desktop:open-attachment',
    'http://127.0.0.1:1/api/attachments/download?t=x',
  ]);
  // v0.93 (1.13): depois de um confirm nativo a página pede ao processo principal o foco do teclado.
  assert.equal(mainWorld.length, 1, 'preload não preparou os diálogos nativos');
  const page = { confirm: (m) => m === 'sim?', standDesktop: exposed.standDesktop };
  new Function('window', mainWorld[0])(page);
  assert.equal(page.confirm('sim?'), true, 'confirm deixou de devolver a resposta');
  assert.deepEqual(invoked.at(-1), ['desktop:refocus']);

  // 2. main: segunda instância sai logo.
  let quit = 0;
  const appBase = (lock) => ({
    ...Object.fromEntries(['setAppUserModelId', 'setPath', 'on', 'exit'].map((k) => [k, () => {}])),
    getPath: () => tmp,
    requestSingleInstanceLock: () => lock,
    quit: () => quit++,
    whenReady: () => new Promise(() => {}),
  });
  const electronStub = (app, extra = {}) =>
    new Proxy(
      { app, ipcMain: { handle: () => {} }, ...extra },
      { get: (t, k) => (k in t ? t[k] : anything()) },
    );
  loadWithStubs(path.join(root, 'desktop', 'main.cjs'), electronStub(appBase(false)));
  assert.equal(quit, 1, 'segunda instância não saiu');

  // 3. main: primeira instância arranca o servidor e abre a janela.
  const resources = path.join(tmp, 'resources');
  const bundled = path.join(resources, 'app', 'desktop', 'bin', 'StandLogisticsDesktopUpdater.exe');
  fs.mkdirSync(path.dirname(bundled), { recursive: true });
  fs.writeFileSync(bundled, '');
  process.resourcesPath = resources;
  // Atalho do Windows já existente recebe o ícone do programa (antigo ux-review-v047: syncWindowsShortcuts).
  const icon = path.join(resources, 'app', 'assets', 'StandLogistics.ico');
  fs.mkdirSync(path.dirname(icon), { recursive: true });
  fs.writeFileSync(icon, '');
  process.env.USERPROFILE = path.join(tmp, 'profile');
  process.env.APPDATA = path.join(tmp, 'appdata'); // não tocar nos atalhos reais do Menu Iniciar
  const lnk = path.join(tmp, 'profile', 'Desktop', 'Stand Logistics.lnk');
  fs.mkdirSync(path.dirname(lnk), { recursive: true });
  fs.writeFileSync(lnk, '');
  const shortcuts = [];
  const shell = {
    readShortcutLink: () => ({ target: 'x' }),
    writeShortcutLink: (file, op, opts) => shortcuts.push({ file, op, opts }),
  };
  process.env.STAND_DESKTOP_DATA_ROOT = path.join(tmp, 'userdata');
  let ready;
  const readyCalled = new Promise((r) => (ready = r));
  const handles = [];
  const windows = [];
  const spawned = [];
  const childProcess = {
    ...require('node:child_process'),
    spawn: (cmd, args, opts) => {
      const child = Object.assign(new EventEmitter(), {
        pid: 4242,
        exitCode: null,
        signalCode: null,
        kill() {},
      });
      spawned.push({ cmd, args, env: opts.env });
      const s = http.createServer((req, res) =>
        res.end(JSON.stringify({ ok: true, pid: 4242, version: 'teste' })),
      );
      s.listen(Number(opts.env.STAND_PORT), '127.0.0.1');
      servers.push(s);
      return child;
    },
  };
  const app = {
    ...appBase(true),
    whenReady: () => {
      const p = Promise.resolve();
      setTimeout(ready, 0);
      return p;
    },
  };
  class BrowserWindow {
    constructor(opts) {
      windows.push(opts);
      return new Proxy(this, { get: (t, k) => (k === 'isDestroyed' ? () => false : anything()) });
    }
  }
  loadWithStubs(
    path.join(root, 'desktop', 'main.cjs'),
    electronStub(app, { BrowserWindow, shell, ipcMain: { handle: (ch) => handles.push(ch) } }),
    { 'node:child_process': childProcess },
  );
  await readyCalled;
  for (let i = 0; i < 100 && !windows.length; i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(spawned.length, 1, 'servidor local não foi lançado');
  const env = spawned[0].env;
  assert.equal(env.ELECTRON_RUN_AS_NODE, '1', 'servidor tem de correr como Node');
  assert.equal(spawned[0].args[0], path.join(resources, 'app', 'app', 'server.mjs'));
  assert.equal(env.STAND_DATA_DIR, path.join(tmp, 'userdata', 'data'), 'dados fora da pasta do programa');
  assert.equal(env.STAND_CONFIG_DIR, path.join(tmp, 'userdata'));
  assert.equal(env.STAND_UPDATE_HELPER, bundled, 'atualizador incluído no programa');
  assert.ok(env.STAND_DESKTOP_UPDATE_MARKER, 'marcador de atualização em falta');
  assert.equal(windows.length, 1, 'janela principal não abriu');
  const web = windows[0].webPreferences;
  assert.equal(web.contextIsolation, true);
  assert.equal(web.nodeIntegration, false);
  assert.equal(web.sandbox, true);
  assert.equal(web.preload, path.join(resources, 'app', 'desktop', 'preload.cjs'));
  if (process.platform === 'win32') {
    assert.equal(shortcuts.length, 1, 'atalho do ambiente de trabalho não foi atualizado');
    assert.equal(shortcuts[0].file, lnk);
    assert.equal(shortcuts[0].opts.icon, icon);
  }
  for (const ch of [
    'desktop:open-attachment',
    'desktop:open-external',
    'desktop:open-data',
    'desktop:refocus',
  ])
    assert.ok(handles.includes(ch), `canal ${ch} em falta`);
  console.log(
    'PASS',
    JSON.stringify({ singleInstance: true, isolatedWindow: true, backendEnv: true, preload: true }),
  );
} finally {
  await closeAll();
  fs.rmSync(tmp, { recursive: true, force: true });
  setTimeout(() => process.exit(process.exitCode || 0), 50);
}
