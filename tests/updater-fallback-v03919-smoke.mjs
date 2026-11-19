// O servidor escolhe o atualizador: STAND_UPDATE_HELPER (se existir) > desktop/bin (incluído no programa) >
// launcher/StandLogisticsUpdater.exe antigo. Chama updateHelperSource() num processo à parte (importar o servidor
// arranca-o), com o repositório que tem os dois atualizadores.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const bundled = path.join(root, 'desktop', 'bin', 'StandLogisticsDesktopUpdater.exe');
const legacy = path.join(root, 'launcher', 'StandLogisticsUpdater.exe');
assert.ok(fs.existsSync(bundled), 'bundled updater missing');
assert.ok(fs.existsSync(legacy), 'cenário: o launcher antigo também existe');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-updater-'));
const pick = (extra = {}) => {
  const r = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      "const m=await import('./app/update-helper.mjs');console.log('PICK='+m.updateHelperSource());process.exit(0)",
    ],
    {
      cwd: root,
      encoding: 'utf8',
      timeout: 30000,
      env: {
        ...process.env,
        STAND_PORT: '0',
        STAND_HOST: '127.0.0.1',
        STAND_DATA_DIR: path.join(tmp, 'data'),
        STAND_BACKUP_DIR: path.join(tmp, 'backups'),
        STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
        STAND_DISABLE_EXTERNAL_BACKUP: '1',
        STAND_UPDATE_HELPER: '',
        NODE_NO_WARNINGS: '1',
        ...extra,
      },
    },
  );
  assert.ok(!r.error, `updateHelperSource não terminou: ${r.error?.message}`);
  const line = r.stdout.split(/\r?\n/).find((l) => l.startsWith('PICK='));
  assert.ok(line, `updateHelperSource não respondeu: ${r.stdout}${r.stderr}`);
  return line.slice(5);
};
try {
  assert.equal(pick(), bundled, 'deve preferir o atualizador incluído (desktop/bin) ao launcher antigo');
  const custom = path.join(tmp, 'custom-updater.exe');
  fs.writeFileSync(custom, '');
  assert.equal(pick({ STAND_UPDATE_HELPER: custom }), custom, 'STAND_UPDATE_HELPER tem prioridade');
  assert.equal(
    pick({ STAND_UPDATE_HELPER: path.join(tmp, 'nao-existe.exe') }),
    bundled,
    'helper inexistente é ignorado',
  );
  console.log('PASS', JSON.stringify({ bundledFirst: true, customOverride: true }));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
