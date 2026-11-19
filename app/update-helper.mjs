import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { ROOT, DATA_DIR, now, appMigrationStatus } from './db.mjs';
import { APP_VERSION } from './version.mjs';
import { DESKTOP_MODE } from './server-context.mjs';

export function updateHelperSource() {
  const custom = process.env.STAND_UPDATE_HELPER ? path.resolve(process.env.STAND_UPDATE_HELPER) : '';
  if (custom && fs.existsSync(custom)) return custom;
  const bundled = path.join(ROOT, 'desktop', 'bin', 'StandLogisticsDesktopUpdater.exe');
  if (fs.existsSync(bundled)) return bundled;
  const exe = path.join(ROOT, 'launcher', 'StandLogisticsUpdater.exe');
  if (fs.existsSync(exe)) return exe;
  throw new Error('update_helper_missing');
}
export async function spawnUpdateHelper(mode, extra = {}) {
  const src = updateHelperSource(),
    ext = process.platform === 'win32' ? '.exe' : '',
    tmp = path.join(
      os.tmpdir(),
      `StandLogisticsUpdater-${Date.now()}-${randomBytes(4).toString('hex')}${ext}`,
    );
  const args = ['--mode', mode, '--root', ROOT];
  if (extra.package) args.push('--package', extra.package);
  if (extra.rollback) args.push('--rollback', extra.rollback);
  if (extra.noRestart) args.push('--no-restart');
  try {
    fs.copyFileSync(src, tmp);
    fs.chmodSync(tmp, 0o755);
    const recoveryHelper = path.join(
      process.env.STAND_UPDATE_DIR || path.join(ROOT, 'updates'),
      'recovery-helper' + ext,
    );
    fs.mkdirSync(path.dirname(recoveryHelper), { recursive: true });
    fs.copyFileSync(src, recoveryHelper);
    const helperEnv = { ...process.env };
    for (const key of Object.keys(helperEnv))
      if (key.toUpperCase() === 'ELECTRON_RUN_AS_NODE') delete helperEnv[key];
    const helperLog = fs.openSync(
      path.join(process.env.STAND_UPDATE_DIR || path.join(ROOT, 'updates'), 'helper-' + mode + '.log'),
      'a',
    );
    let c;
    try {
      c = spawn(tmp, args, {
        detached: true,
        stdio: ['ignore', helperLog, helperLog],
        windowsHide: true,
        env: helperEnv,
        cwd: os.tmpdir(),
      });
    } finally {
      fs.closeSync(helperLog);
    }
    await new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          c.kill();
        } catch {}
        reject(new Error('start_timeout'));
      }, 5000);
      timer.unref?.();
      c.once('spawn', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      });
      c.once('error', (e) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(e);
      });
    });
    const marker = process.env.STAND_DESKTOP_UPDATE_MARKER;
    if (marker) {
      const row = JSON.parse(fs.readFileSync(marker, 'utf8'));
      fs.writeFileSync(marker, JSON.stringify({ ...row, helperPid: c.pid, helperPath: tmp }, null, 2));
    }
    c.unref();
    return { pid: c.pid, helper: tmp };
  } catch (e) {
    try {
      fs.rmSync(tmp, { force: true });
    } catch {}
    throw new Error(`update_helper_start_failed:${e.message}`);
  }
}
export function clearDesktopUpdateMarker() {
  const file = process.env.STAND_DESKTOP_UPDATE_MARKER;
  if (DESKTOP_MODE && file)
    try {
      fs.rmSync(file, { force: true });
    } catch (e) {
      console.error('[update marker]', e.message);
    }
}

export function writeUpdateSchemaMarker() {
  fs.writeFileSync(
    path.join(DATA_DIR, 'update-schema.json'),
    JSON.stringify({ schema: appMigrationStatus().current, version: APP_VERSION, at: now() }, null, 2),
  );
}
export function writeDesktopUpdateMarker(mode, to = '') {
  const file = process.env.STAND_DESKTOP_UPDATE_MARKER;
  if (!DESKTOP_MODE || !file) return;
  fs.writeFileSync(
    file,
    JSON.stringify(
      { mode, to, from: APP_VERSION, at: now(), electronPid: Number(process.env.STAND_ELECTRON_PID || 0) },
      null,
      2,
    ),
  );
}
