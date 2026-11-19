'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const alive = (pid) => {
  if (!Number.isInteger(Number(pid)) || Number(pid) <= 0) return false;
  try {
    process.kill(Number(pid), 0);
    return true;
  } catch {
    return false;
  }
};
function transaction(updateDir) {
  const file = path.join(updateDir, 'update-transaction.jsonl');
  if (!fs.existsSync(file)) return null;
  const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const row = JSON.parse(lines[i]);
      if (row.root) return row;
    } catch {}
  }
  return { unreadable: true };
}
function markerState(marker, updateDir, { recover = false } = {}) {
  const tx = transaction(updateDir);
  let row = null,
    mtime = 0;
  if (marker && fs.existsSync(marker)) {
    mtime = fs.statSync(marker).mtimeMs;
    try {
      row = JSON.parse(fs.readFileSync(marker, 'utf8'));
    } catch {
      row = {};
    }
  }
  if (!row && !tx) return { busy: false, recoveryNeeded: false };
  const pid = tx?.helperPid || row?.helperPid,
    live = alive(pid),
    fresh = !pid && Date.now() - mtime < 15000;
  if (live || fresh) return { busy: true, recoveryNeeded: false };
  if (tx) return { busy: true, recoveryNeeded: true, phase: tx.phase || 'unknown' };
  if (recover && marker) {
    fs.rmSync(marker, { force: true });
    return { busy: false, recoveryNeeded: false, recovered: true };
  }
  return { busy: false, recoveryNeeded: false, recovered: false };
}
module.exports = { markerState, transaction, alive };
