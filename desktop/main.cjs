'use strict';
const { app, BrowserWindow, shell, ipcMain, dialog, nativeTheme, session, nativeImage } = require('electron');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { renderHtmlToPdf } = require('./pdf-export.cjs');
const dataDirLib = require('./data-dir.cjs');
const net = require('node:net');

const PRODUCT = 'Stand Logistics';
const APP_ID = 'com.standlogistics.desktop';
const isWindows = process.platform === 'win32';
let mainWindow = null;
let backend = null;
let backendPort = 0;
let quitting = false;
let backendRestarted = false;
let backendStarting = false;

function appRoot() {
  return path.join(process.resourcesPath, 'app');
}
function userRoot() {
  if (process.env.STAND_DESKTOP_DATA_ROOT) return path.resolve(process.env.STAND_DESKTOP_DATA_ROOT);
  if (isWindows && process.env.LOCALAPPDATA) return path.join(process.env.LOCALAPPDATA, PRODUCT);
  return path.join(app.getPath('userData'), PRODUCT);
}
// Pasta de dados: lida uma só vez no arranque (a escolha nova só vale após reiniciar).
let dataDirState = null;
function dataDirResolution() {
  if (!dataDirState) {
    const root = userRoot();
    let configText = '';
    try {
      configText = fs.readFileSync(path.join(root, dataDirLib.CONFIG_NAME), 'utf8');
    } catch {}
    dataDirState = dataDirLib.resolveDataDir({ root, configText, exists: dataDirLib.fsProbes(fs).exists });
  }
  return dataDirState;
}
function readDataDirConfig() {
  try {
    return fs.readFileSync(path.join(userRoot(), dataDirLib.CONFIG_NAME), 'utf8');
  } catch {
    return '';
  }
}
// Pasta escolhida mas ainda não em uso (só vale após reiniciar).
function pendingDataDir() {
  const cfg = dataDirLib.resolveDataDir({
    root: userRoot(),
    configText: readDataDirConfig(),
    exists: dataDirLib.fsProbes(fs).exists,
  });
  return !cfg.fallback && !dataDirLib.samePath(cfg.dir, dataDirResolution().dir) ? cfg.dir : '';
}
// Pasta configurada em falta (disco/NAS desligado): perguntar antes de arrancar com uma base nova.
async function resolveDataDirAtBoot() {
  for (;;) {
    const r = dataDirResolution();
    if (!r.fallback) return;
    log(`Pasta de dados configurada indisponível (${r.reason}).`);
    const forced = process.env.STAND_TEST_DATA_DIR_FALLBACK_CHOICE;
    let choice = forced;
    if (!forced) {
      let cfgDir = '';
      try {
        cfgDir = JSON.parse(readDataDirConfig())?.dir || '';
      } catch {}
      const ask = await dialog.showMessageBox({
        type: 'warning',
        buttons: ['Tentar outra vez', 'Usar a pasta por omissão', 'Sair'],
        defaultId: 0,
        cancelId: 2,
        title: 'Pasta da base de dados indisponível',
        message: 'A pasta da base de dados escolhida não está disponível.',
        detail:
          (cfgDir ? cfgDir + '\n\n' : '') +
          'Se for um disco externo ou de rede, liga-o e tenta outra vez. Se continuares com a pasta por omissão, será usada outra base de dados (a original não é alterada).',
      });
      choice = dataDirLib.fallbackChoice(ask.response);
    }
    if (choice === 'retry') {
      dataDirState = null;
      continue;
    }
    if (choice === 'default') return;
    log('Arranque cancelado pelo utilizador (pasta de dados indisponível).');
    app.exit(0);
    return 'quit';
  }
}
function paths() {
  const root = userRoot(),
    data = dataDirResolution().dir;
  return {
    root,
    data,
    backups: path.join(root, 'backups'),
    updates: path.join(root, 'updates'),
    logs: path.join(root, 'logs'),
    login: path.join(root, 'PRIMEIRO-LOGIN.txt'),
    control: path.join(data, 'server-control.json'),
    ready: path.join(root, 'desktop-ready.json'),
    updateMarker: path.join(root, 'desktop-update-in-progress.json'),
  };
}
function ensureDirs() {
  const p = paths();
  for (const d of [p.root, p.data, p.backups, p.updates, p.logs]) fs.mkdirSync(d, { recursive: true });
  return p;
}
function log(line) {
  try {
    const p = ensureDirs();
    fs.appendFileSync(path.join(p.logs, 'desktop.log'), `[${new Date().toISOString()}] ${line}\n`);
  } catch {}
}
function readPackage() {
  try {
    return JSON.parse(fs.readFileSync(path.join(appRoot(), 'package.json'), 'utf8'));
  } catch {
    return { version: '0.0.0' };
  }
}
function isProcessAlive(pid) {
  try {
    process.kill(Number(pid), 0);
    return true;
  } catch {
    return false;
  }
}
// Acesso pela rede local: desligado por omissão (o servidor só escuta em 127.0.0.1).
// Liga-se em Definições → "Acesso local / rede"; o ficheiro é escrito pelo servidor (app/server-context.mjs).
function backendHost() {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(userRoot(), 'desktop-network.json'), 'utf8'));
    return cfg?.lan === true ? '0.0.0.0' : '127.0.0.1';
  } catch {
    return '127.0.0.1';
  }
}
function findFreePort(start = 3030, end = 3060, host = backendHost()) {
  return new Promise((resolve, reject) => {
    let p = start;
    const test = () => {
      if (p > end) return reject(new Error('Sem portas livres entre 3030 e 3060.'));
      const s = net.createServer();
      s.once('error', () => {
        p++;
        test();
      });
      s.once('listening', () => s.close(() => resolve(p)));
      s.listen(p, host);
    };
    test();
  });
}
function health(port, timeout = 1200) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout }, (res) => {
      let b = '';
      res.on('data', (c) => (b += c));
      res.on('end', () => {
        try {
          const j = JSON.parse(b);
          j.ok ? resolve(j) : reject(new Error('health_not_ok'));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('health_timeout')));
    req.on('error', reject);
  });
}
async function waitHealth(port, ms = 30000, expectedPid = 0, alive = () => true) {
  const until = Date.now() + ms;
  let last;
  while (Date.now() < until) {
    if (!alive()) throw new Error('backend_exited_before_ready');
    try {
      const info = await health(port, 1000);
      if (expectedPid && info.pid !== expectedPid) throw new Error('backend_identity_mismatch');
      return info;
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw last || new Error('backend_timeout');
}
function backendEnv(port) {
  const p = ensureDirs(),
    root = appRoot(),
    bundledUpdater = path.join(root, 'desktop', 'bin', 'StandLogisticsDesktopUpdater.exe'),
    updater = fs.existsSync(bundledUpdater)
      ? bundledUpdater
      : path.join(process.resourcesPath, 'updater', 'StandLogisticsDesktopUpdater.exe');
  return {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    STAND_DESKTOP: '1',
    STAND_ELECTRON_PID: String(process.pid),
    STAND_PORT: String(port),
    STAND_HOST: backendHost(),
    STAND_DATA_DIR: p.data,
    STAND_BACKUP_DIR: p.backups,
    STAND_LOGIN_FILE: p.login,
    STAND_UPDATE_DIR: p.updates,
    STAND_CONFIG_DIR: p.root,
    STAND_DESKTOP_ROOT: path.dirname(process.execPath),
    STAND_DESKTOP_EXE: process.execPath,
    STAND_UPDATE_HELPER: updater,
    STAND_DESKTOP_READY_FILE: p.ready,
    STAND_DESKTOP_UPDATE_MARKER: p.updateMarker,
  };
}
function recoverUpdateAtBoot() {
  const p = paths();
  const journalPath = path.join(p.updates, 'update-transaction.jsonl');
  if (!fs.existsSync(journalPath)) return;
  try {
    const lines = fs.readFileSync(journalPath, 'utf8').trim().split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        const tx = JSON.parse(lines[i]);
        if (tx && tx.root) {
          if (tx.helperPid && isProcessAlive(tx.helperPid)) {
            log(`Atualizador ativo no arranque (PID ${tx.helperPid}); recuperação ignorada.`);
            return;
          }
          break;
        }
      } catch {}
    }
  } catch {}
  const helper = path.join(p.updates, 'recovery-helper' + (isWindows ? '.exe' : ''));
  if (!fs.existsSync(helper))
    throw new Error('Atualização interrompida: helper de recuperação em falta. Usa o Setup por cima.');
  const env = backendEnv(3030);
  delete env.ELECTRON_RUN_AS_NODE;
  execFileSync(helper, ['--mode', 'recover', '--root', appRoot(), '--no-restart'], {
    env,
    cwd: require('node:os').tmpdir(),
    windowsHide: true,
    timeout: 120000,
  });
  log('Diário de atualização verificado no arranque.');
}
async function startBackend() {
  backendStarting = true;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      backendPort = await findFreePort();
      const p = ensureDirs(),
        server = path.join(appRoot(), 'app', 'server.mjs'),
        errorLog = path.join(p.logs, 'backend-error.log');
      const out = fs.openSync(path.join(p.logs, 'backend.log'), 'a'),
        err = fs.openSync(errorLog, 'a'),
        errorOffset = fs.fstatSync(err).size;
      log(`A iniciar backend em ${backendPort} · ${server}`);
      const child = spawn(process.execPath, [server], {
        cwd: appRoot(),
        env: backendEnv(backendPort),
        windowsHide: true,
        stdio: ['ignore', out, err],
      });
      backend = child;
      fs.closeSync(out);
      fs.closeSync(err);
      let healthy = false,
        spawnError = null;
      child.once('error', (e) => {
        spawnError = e;
        log(`Erro backend: ${e.stack || e.message}`);
      });
      child.once('exit', (code, signal) => {
        log(`Backend terminou · code=${code} signal=${signal}`);
        if (backend === child) backend = null;
        if (healthy && !backendStarting && !quitting && !fs.existsSync(p.updateMarker)) handleBackendExit();
      });
      try {
        const info = await waitHealth(
          backendPort,
          30000,
          child.pid,
          () => !spawnError && child.exitCode === null && child.signalCode === null,
        );
        healthy = true;
        log(`Backend saudável · ${info.version}`);
        return info;
      } catch (e) {
        if (child.exitCode === null && child.signalCode === null) child.kill();
        let detail = '';
        try {
          detail = fs.readFileSync(errorLog).subarray(errorOffset).toString();
        } catch {}
        if (detail.includes('EADDRINUSE') && attempt < 2) {
          log('Porta ocupada durante o arranque; a escolher outra porta.');
          continue;
        }
        throw spawnError || e;
      }
    }
  } finally {
    backendStarting = false;
  }
}
async function handleBackendExit() {
  if (backendRestarted || quitting) return;
  backendRestarted = true;
  await new Promise((r) => setTimeout(r, 900));
  try {
    await startBackend();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.loadURL(`http://127.0.0.1:${backendPort}`);
  } catch (e) {
    log(`Reinício backend falhou: ${e.stack || e.message}`);
    showFatal(e);
  }
}
function shutdownBackend() {
  return new Promise((resolve) => {
    const p = paths();
    let ctl;
    try {
      ctl = JSON.parse(fs.readFileSync(p.control, 'utf8'));
    } catch {
      return resolve();
    }
    const body = Buffer.from(JSON.stringify({ controlToken: ctl.controlToken || '' }));
    const req = http.request(
      {
        host: '127.0.0.1',
        port: Number(ctl.port || backendPort),
        path: '/api/system/shutdown',
        method: 'POST',
        timeout: 1500,
        headers: { 'Content-Type': 'application/json', 'Content-Length': body.length },
      },
      (res) => {
        res.resume();
        res.on('end', () => resolve());
      },
    );
    req.on('timeout', () => {
      req.destroy();
      resolve();
    });
    req.on('error', () => resolve());
    req.write(body);
    req.end();
    setTimeout(resolve, 1800).unref();
  });
}
function safeExternal(url) {
  try {
    const u = new URL(url);
    return ['https:', 'mailto:'].includes(u.protocol);
  } catch {
    return false;
  }
}
function syncWindowsShortcuts(iconPath) {
  if (!isWindows || !fs.existsSync(iconPath) || typeof shell.writeShortcutLink !== 'function') return;
  const candidates = [];
  if (process.env.USERPROFILE)
    candidates.push(path.join(process.env.USERPROFILE, 'Desktop', PRODUCT + '.lnk'));
  if (process.env.APPDATA)
    candidates.push(
      path.join(
        process.env.APPDATA,
        'Microsoft',
        'Windows',
        'Start Menu',
        'Programs',
        PRODUCT,
        PRODUCT + '.lnk',
      ),
    );
  for (const lnk of candidates) {
    try {
      if (fs.existsSync(lnk)) {
        const cur = shell.readShortcutLink(lnk);
        shell.writeShortcutLink(lnk, 'update', {
          ...cur,
          icon: iconPath,
          iconIndex: 0,
          appUserModelId: APP_ID,
        });
      }
    } catch {}
  }
}
async function createWindow() {
  const icon = path.join(appRoot(), 'assets', 'StandLogistics.ico');
  const winIcon = fs.existsSync(icon) ? nativeImage.createFromPath(icon) : icon;
  syncWindowsShortcuts(icon);
  try {
    if (session?.defaultSession) {
      await Promise.race([session.defaultSession.clearCache(), new Promise((r) => setTimeout(r, 1500))]);
    }
  } catch {}
  mainWindow = new BrowserWindow({
    title: PRODUCT,
    width: 1500,
    height: 960,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    backgroundColor: '#f5f7fb',
    icon: winIcon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(appRoot(), 'desktop', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: true,
    },
  });
  try {
    if (isWindows && winIcon) mainWindow.setIcon(winIcon);
  } catch {}
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F5' || ((input.control || input.meta) && input.key.toLowerCase() === 'r')) {
      mainWindow.webContents.reloadIgnoringCache();
    }
    if (
      input.key === 'F12' ||
      ((input.control || input.meta) && input.shift && input.key.toLowerCase() === 'i')
    ) {
      mainWindow.webContents.toggleDevTools();
    }
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank')
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1100,
          height: 850,
          title: 'Dossier da Feira',
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true,
          },
        },
      };
    if (safeExternal(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  mainWindow.webContents.on('did-create-window', (child) => {
    child.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    child.webContents.on('will-navigate', (event, url) => {
      if (url !== 'about:blank') {
        event.preventDefault();
        if (safeExternal(url)) shell.openExternal(url).catch(() => {});
      }
    });
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = `http://127.0.0.1:${backendPort}`;
    let local = false;
    try {
      local = new URL(url).origin === allowed;
    } catch {}
    if (!local) {
      event.preventDefault();
      if (safeExternal(url)) shell.openExternal(url).catch(() => {});
    }
  });
  mainWindow.webContents.on('render-process-gone', (_e, d) => log(`Renderer terminou: ${JSON.stringify(d)}`));
  mainWindow.once('ready-to-show', () => {
    try {
      if (isWindows && winIcon) mainWindow.setIcon(winIcon);
    } catch {}
    mainWindow.show();
    mainWindow.focus();
  });
  mainWindow.webContents.once('did-finish-load', () => {
    try {
      const pkg = writeReadySignal();
      log(`Janela pronta · v${pkg.version}`);
    } catch (e) {
      log('Não foi possível confirmar o arranque: ' + e.message);
      return showFatal(e);
    }
  });
  mainWindow.loadURL(`http://127.0.0.1:${backendPort}`);
}
// Sinal de arranque saudável lido pelo atalho (/start) e pelo atualizador.
function writeReadySignal() {
  const pkg = readPackage();
  fs.writeFileSync(
    paths().ready,
    JSON.stringify(
      { ok: true, version: pkg.version, pid: process.pid, port: backendPort, at: new Date().toISOString() },
      null,
      2,
    ),
  );
  return pkg;
}
function showFatal(error) {
  const p = paths();
  const msg = String(error?.stack || error?.message || error || 'Erro desconhecido');
  log(`FATAL: ${msg}`);
  if (!mainWindow || mainWindow.isDestroyed())
    mainWindow = new BrowserWindow({ width: 900, height: 620, show: true, backgroundColor: '#ffffff' });
  const html =
    `<!doctype html><meta charset="utf-8"><title>Stand Logistics</title>` +
    `<style>body{font:15px Segoe UI,Arial;background:#f6f7fb;color:#172033;padding:50px}` +
    `.box{max-width:760px;margin:auto;background:#fff;border:1px solid #e3e7ee;border-radius:16px;padding:28px;box-shadow:0 10px 30px #0001}` +
    `h1{margin-top:0}code{display:block;white-space:pre-wrap;background:#f3f4f6;padding:14px;border-radius:10px;margin:18px 0}small{color:#667085}</style>` +
    `<div class=box><h1>Não foi possível iniciar o Stand Logistics</h1><p>Os teus dados não foram eliminados. Fecha a aplicação e volta a tentar.</p>` +
    `<code>${msg.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</code>` +
    `<small>Logs: ${p.logs}</small></div>`;
  mainWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
}

ipcMain.handle('desktop:info', () => {
  const p = paths(),
    pkg = readPackage();
  return {
    desktop: true,
    version: pkg.version,
    electron: process.versions.electron,
    node: process.versions.node,
    chromium: process.versions.chrome,
    dataRoot: p.root,
    programRoot: path.dirname(process.execPath),
  };
});
ipcMain.handle('desktop:data-dir-info', () => {
  const r = dataDirResolution();
  return { ...r, defaultDir: path.join(userRoot(), 'data'), pending: pendingDataDir() };
});
ipcMain.handle('desktop:choose-data-dir', async () => {
  const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
  const pick = await dialog.showOpenDialog(parent, {
    title: 'Escolher a pasta da base de dados',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (pick.canceled || !pick.filePaths?.[0]) return { ok: false, canceled: true };
  const dir = path.resolve(pick.filePaths[0]);
  const check = dataDirLib.validateChosenDir(dir, { ...dataDirLib.fsProbes(fs), root: userRoot() });
  if (!check.ok) return { ok: false, reason: check.reason, dir };
  const file = path.join(userRoot(), dataDirLib.CONFIG_NAME);
  const active = dataDirResolution();
  const isDefault = dataDirLib.samePath(dir, path.join(userRoot(), 'data'));
  if (dataDirLib.samePath(active.dir, dir)) {
    // Em fallback e a escolha é a pasta por omissão: limpa a configuração obsoleta.
    if (active.fallback && isDefault) {
      fs.rmSync(file, { force: true });
      dataDirState = { dir: active.dir, fallback: false, reason: '' };
      log('Configuração da pasta de dados limpa (pasta por omissão).');
      return { ok: true, cleared: true, dir };
    }
    if (!pendingDataDir()) return { ok: true, unchanged: true, dir };
    // Voltou à pasta em uso: cancela a mudança pendente.
    if (isDefault) fs.rmSync(file, { force: true });
    else fs.writeFileSync(file, JSON.stringify({ dir }, null, 2));
    return { ok: true, unchanged: true, dir };
  }
  fs.writeFileSync(file + '.tmp', JSON.stringify({ dir }, null, 2));
  fs.renameSync(file + '.tmp', file);
  log(`Pasta de dados alterada para ${dir} (a reiniciar).`);
  const ask = await dialog.showMessageBox(parent, {
    type: 'question',
    buttons: ['Reiniciar agora', 'Mais tarde'],
    defaultId: 0,
    cancelId: 1,
    title: 'Pasta da base de dados',
    message: 'Reiniciar agora?',
    detail: `A nova pasta só é usada depois de reiniciar: ${dir}`,
  });
  if (ask.response === 0) {
    app.relaunch();
    app.quit();
  }
  return { ok: true, dir, restarting: ask.response === 0 };
});
ipcMain.handle('desktop:open-data', () => shell.openPath(paths().root));
ipcMain.handle('desktop:open-external', (_e, url) =>
  safeExternal(url) ? shell.openExternal(url) : Promise.reject(new Error('blocked_url')),
);
ipcMain.handle('desktop:show-login-file', () => shell.showItemInFolder(paths().login));
// v0.93 (1.13): depois de um alert/confirm nativo (Windows) a janela só volta a receber teclado se perder
// e ganhar o foco do sistema; só quando ainda é a janela ativa (não rouba o foco a outro programa).
ipcMain.handle('desktop:refocus', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win || win.isDestroyed() || !win.isFocused()) return false;
  win.blur();
  win.focus();
  return true;
});
// Rascunho de e-mail (.eml com X-Unsent) gerado pela app: grava numa pasta temporária e abre no programa de e-mail.
ipcMain.handle('desktop:open-email-draft', async (_e, eml, filename) => {
  if (typeof eml !== 'string' || !eml || eml.length > 15 * 1024 * 1024) throw new Error('invalid_eml');
  const base =
    path
      .basename(String(filename || 'Email'))
      .replace(/\.eml$/i, '')
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .slice(0, 120) || 'Email';
  const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'stand-logistics-mail-'));
  const file = path.join(dir, `${base}.eml`);
  fs.writeFileSync(file, eml, 'utf8');
  const err = await shell.openPath(file);
  if (err) throw new Error(err);
  return true;
});
// «Guardar PDF» do mapa de Controlo: janela oculta com o HTML -> printToPDF (vetorial, com fundos) -> «Guardar como» -> Explorador.
ipcMain.handle('desktop:save-pdf', async (_e, html, suggestedName) => {
  if (typeof html !== 'string' || !html || html.length > 15 * 1024 * 1024) throw new Error('invalid_html');
  const base =
    path
      .basename(String(suggestedName || 'Mapa'))
      .replace(/\.pdf$/i, '')
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .slice(0, 120) || 'Mapa';
  const pdf = await renderHtmlToPdf(html, { BrowserWindow, tempRoot: app.getPath('temp') });
  const saveOpts = {
    title: 'Guardar PDF',
    defaultPath: path.join(app.getPath('documents'), `${base}.pdf`),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  };
  const target =
    mainWindow && !mainWindow.isDestroyed()
      ? await dialog.showSaveDialog(mainWindow, saveOpts)
      : await dialog.showSaveDialog(saveOpts);
  if (target.canceled || !target.filePath) return { ok: false, canceled: true };
  fs.writeFileSync(target.filePath, pdf);
  shell.showItemInFolder(target.filePath);
  return { ok: true, path: target.filePath };
});
// Pacote por pessoa (Comunicação, v0.93 2C): grava o PDF em Ambiente de trabalho\Envios\<Feira>\<Pessoa>.pdf,
// sem nunca escrever por cima (« (2)», « (3)»…), e mostra-o no Explorador para o arrastar para o WhatsApp.
const packName = (v, fallback) =>
  String(v || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 100)
    .replace(/^(con|prn|aux|nul|com\d|lpt\d)$/i, '_$1') || fallback;
ipcMain.handle('desktop:save-pack', async (_e, bytes, fairName, personName) => {
  const buf = Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(0));
  if (buf.length < 5 || buf.length > 100 * 1024 * 1024 || buf.subarray(0, 5).toString('latin1') !== '%PDF-')
    throw new Error('invalid_pdf');
  const dir = path.join(app.getPath('desktop'), 'Envios', packName(fairName, 'Feira'));
  fs.mkdirSync(dir, { recursive: true });
  const base = packName(personName, 'Pessoa');
  for (let n = 1; n < 1000; n++) {
    const file = path.join(dir, n === 1 ? `${base}.pdf` : `${base} (${n}).pdf`);
    try {
      fs.writeFileSync(file, buf, { flag: 'wx' });
    } catch (e) {
      if (e.code === 'EEXIST') continue;
      throw e;
    }
    shell.showItemInFolder(file);
    return { ok: true, path: file };
  }
  throw new Error('too_many_files');
});
// Abre um anexo no programa predefinido do Windows (PDF, imagem, DWG…): só aceita URLs de download do próprio servidor local.
ipcMain.handle(
  'desktop:open-attachment',
  (_e, url) =>
    new Promise((resolve, reject) => {
      let u;
      try {
        u = new URL(url);
      } catch {
        return reject(new Error('blocked_url'));
      }
      if (u.origin !== `http://127.0.0.1:${backendPort}` || u.pathname !== '/api/attachments/download')
        return reject(new Error('blocked_url'));
      http
        .get(u, (res) => {
          if (res.statusCode !== 200) {
            res.resume();
            return reject(new Error('download_failed_' + res.statusCode));
          }
          const m = /filename="([^"]+)"/.exec(String(res.headers['content-disposition'] || ''));
          const name = path.basename(m ? m[1] : 'anexo').replace(/[<>:"/\|?*\x00-\x1f]/g, '_') || 'anexo';
          const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'stand-logistics-'));
          const file = path.join(dir, name);
          const out = fs.createWriteStream(file);
          res.pipe(out);
          out.on('finish', () =>
            out.close(() =>
              shell.openPath(file).then((err) => (err ? reject(new Error(err)) : resolve(true))),
            ),
          );
          out.on('error', reject);
        })
        .on('error', reject);
    }),
);

app.setAppUserModelId(APP_ID);
try {
  const earlyRoot =
    process.env.STAND_DESKTOP_DATA_ROOT ||
    (isWindows && process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, PRODUCT) : '');
  if (earlyRoot) app.setPath('userData', path.join(earlyRoot, 'electron'));
} catch {}
function registerAppLifecycle() {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      // O atalho apaga o sinal e espera por um novo: com o programa já aberto, confirma-o aqui
      // (antes dava «não confirmou um arranque saudável em 45 segundos»).
      try {
        if (backendPort) writeReadySignal();
      } catch (e) {
        log('Não foi possível confirmar o arranque (segunda instância): ' + e.message);
      }
      try {
        mainWindow.webContents.reloadIgnoringCache();
      } catch {}
    }
  });
  app.on('before-quit', (e) => {
    if (quitting) return;
    quitting = true;
    e.preventDefault();
    shutdownBackend().finally(() => app.exit(0));
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    try {
      if ((await resolveDataDirAtBoot()) === 'quit') return;
      ensureDirs();
      recoverUpdateAtBoot();
      nativeTheme.themeSource = 'system';
      await startBackend();
      createWindow();
    } catch (e) {
      showFatal(e);
    }
  });
}

function isUpdateTransitionActive() {
  try {
    const p = paths();
    return fs.existsSync(p.updateMarker) || fs.existsSync(path.join(p.updates, 'update-transaction.jsonl'));
  } catch {
    return false;
  }
}

const lock = app.requestSingleInstanceLock();
if (lock) {
  registerAppLifecycle();
} else if (!isUpdateTransitionActive()) {
  app.quit();
} else {
  log('A aguardar libertação do bloqueio da instância anterior após atualização...');
  const deadline = Date.now() + 20000;
  const retryLock = () => {
    if (app.requestSingleInstanceLock()) {
      log('Bloqueio da instância adquirido após atualização.');
      registerAppLifecycle();
      return;
    }
    if (Date.now() >= deadline) {
      log('Tempo esgotado a aguardar bloqueio de instância única.');
      app.quit();
      return;
    }
    setTimeout(retryLock, 250);
  };
  setTimeout(retryLock, 250);
}
