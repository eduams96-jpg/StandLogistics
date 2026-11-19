// Base do programa desktop: versão, esquema, formato de atualização e tabela de migrações internas.
// Antes este teste procurava texto em desktop/, app/ e public/; cada verificação passou para comportamento:
// - desktop/main.cjs e preload.cjs → desktop-shell-smoke;
// - atualizador (desktop/updater, formato, SHA-256, reversão) → update-helper, update-start-failure,
//   update-content-validation, update-interruption-recovery; rotas /api/update/* → update-api-smoke;
// - /api/data-health e /api/analytics → intelligence-smoke; STAND_DESKTOP_UPDATE_MARKER → desktop-backend-smoke;
// - ecrãs (atalhos, Análises, SMTP, "Guardar + novo") → e2e ui-contracts; Dados/Definições à vez → lazy-boundaries.
// O instalador (desktop/installer/main.go) só é testado por tools/e2e-installer.mjs, fora da suite (text-tests.md).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  APP_VERSION,
  APP_VERSION_TAG,
  APP_DISPLAY_VERSION,
  APP_SCHEMA_VERSION,
  UPDATE_FORMAT,
} from '../app/version.mjs';

const root = path.resolve(import.meta.dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.equal(pkg.main, 'desktop/main.cjs');
assert.equal(pkg.version, APP_VERSION);
assert.equal(APP_VERSION_TAG, `${APP_VERSION}-desktop`);
assert.match(APP_DISPLAY_VERSION, /Desktop$/);
assert.equal(APP_SCHEMA_VERSION, 3);
assert.equal(UPDATE_FORMAT, 'stand-logistics-update-v1');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-upgrade-framework-'));
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
const { db } = await import('../app/db.mjs');
try {
  const table = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='app_migrations'")
    .get();
  assert.ok(table, 'tabela app_migrations em falta');
  assert.ok(fs.existsSync(path.join(tmp, 'data', 'stand-logistics.db')), 'base fora de STAND_DATA_DIR');
  console.log(
    'PASS',
    JSON.stringify({ version: APP_VERSION, schema: APP_SCHEMA_VERSION, migrationsTable: true }),
  );
} finally {
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
