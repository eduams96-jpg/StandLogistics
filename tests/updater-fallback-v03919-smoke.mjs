// O programa traz o atualizador do desktop (desktop/bin). A ordem "desktop/bin antes do launcher antigo" vivia em
// texto de app/server.mjs; testá-la exige exportar updateHelperSource() (mudança de produto) — anotado em
// text-tests.md e para-v061.md. O desktop-shell-smoke verifica que o Electron passa este atualizador ao servidor.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
assert.ok(fs.existsSync(path.join(root, 'desktop', 'bin', 'StandLogisticsDesktopUpdater.exe')), 'bundled updater missing');
console.log('PASS', JSON.stringify({ bundledUpdater: true }));
