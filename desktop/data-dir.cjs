'use strict';
// Pasta de dados escolhida pelo utilizador (desktop-data-dir.json na raiz da app). Puro, sem Electron.
const path = require('node:path');

const CONFIG_NAME = 'desktop-data-dir.json';
const DB_NAME = 'stand-logistics.db';

function resolveDataDir({ root, configText, exists }) {
  const def = path.join(root, 'data');
  if (configText === undefined || configText === null || String(configText).trim() === '')
    return { dir: def, fallback: false, reason: '' };
  let dir;
  try {
    dir = JSON.parse(configText)?.dir;
  } catch {
    return { dir: def, fallback: true, reason: 'invalid' };
  }
  if (typeof dir !== 'string' || !dir.trim() || !path.isAbsolute(dir))
    return { dir: def, fallback: true, reason: 'invalid' };
  if (!exists(dir)) return { dir: def, fallback: true, reason: 'missing' };
  return { dir, fallback: false, reason: '' };
}

// Comparação de caminhos: sem distinção de maiúsculas no Windows, ignora separador final.
function samePath(a, b, platform = process.platform) {
  const lib = platform === 'win32' ? path.win32 : path.posix;
  const n = (x) => {
    const r = lib.resolve(String(x));
    return platform === 'win32' ? r.toLowerCase() : r;
  };
  return n(a) === n(b);
}

// Pastas internas da app (cópias, atualizações, registos) não podem ser a pasta de dados.
function isReservedDir(dir, root, platform = process.platform) {
  const lib = platform === 'win32' ? path.win32 : path.posix;
  const low = (x) => (platform === 'win32' ? String(x).toLowerCase() : String(x));
  return ['backups', 'updates', 'logs'].some((name) => {
    const rel = lib.relative(low(lib.join(root, name)), low(lib.resolve(String(dir))));
    return !rel || (!rel.startsWith('..') && !lib.isAbsolute(rel));
  });
}

// Resposta do diálogo de pasta em falta: 0 tentar outra vez, 1 pasta por omissão, 2 sair.
function fallbackChoice(response) {
  return { 0: 'retry', 1: 'default', 2: 'quit' }[response] || 'quit';
}

function validateChosenDir(dir, { exists, isEmpty, hasDb, root }) {
  if (typeof dir !== 'string' || !dir.trim() || !path.isAbsolute(dir))
    return { ok: false, reason: 'invalid' };
  if (!exists(dir)) return { ok: false, reason: 'missing' };
  if (root && isReservedDir(dir, root)) return { ok: false, reason: 'reserved' };
  if (hasDb(dir) || isEmpty(dir)) return { ok: true, reason: '' };
  return { ok: false, reason: 'not_empty' };
}

// Sondas reais sobre o sistema de ficheiros (só leitura).
function fsProbes(fs) {
  return {
    exists: (p) => {
      try {
        return fs.statSync(p).isDirectory();
      } catch {
        return false;
      }
    },
    isEmpty: (p) => {
      try {
        return fs.readdirSync(p).length === 0;
      } catch {
        return false;
      }
    },
    hasDb: (p) => {
      try {
        return fs.statSync(path.join(p, DB_NAME)).isFile();
      } catch {
        return false;
      }
    },
  };
}

module.exports = {
  resolveDataDir,
  validateChosenDir,
  fallbackChoice,
  samePath,
  isReservedDir,
  fsProbes,
  CONFIG_NAME,
  DB_NAME,
};
