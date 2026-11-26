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

function validateChosenDir(dir, { exists, isEmpty, hasDb }) {
  if (typeof dir !== 'string' || !dir.trim() || !path.isAbsolute(dir))
    return { ok: false, reason: 'invalid' };
  if (!exists(dir)) return { ok: false, reason: 'missing' };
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

module.exports = { resolveDataDir, validateChosenDir, fsProbes, CONFIG_NAME, DB_NAME };
