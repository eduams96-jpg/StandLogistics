// Acesso pela rede no modo desktop (auditoria v0.89, C3): a opção é guardada em desktop-network.json,
// só se muda a partir do próprio PC, e vindo da rede não se instala/repõe nada nem se veem detalhes do PC.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnServer } from '../tools/lib/spawn-server.mjs';

const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-desktop-network');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const lanIp = Object.values(os.networkInterfaces())
  .flat()
  .find((n) => n && n.family === 'IPv4' && !n.internal)?.address;

const server = await spawnServer({
  dataDir: path.join(tmp, 'data'),
  env: {
    STAND_DESKTOP: '1',
    STAND_HOST: lanIp ? '0.0.0.0' : '127.0.0.1',
    STAND_CONFIG_DIR: tmp,
    STAND_BACKUP_DIR: path.join(tmp, 'backups'),
    STAND_UPDATE_DIR: path.join(tmp, 'updates'),
    STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
  },
});
try {
  const call = async (base, p, { method = 'GET', json, token } = {}) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (json !== undefined) headers['Content-Type'] = 'application/json';
    const r = await fetch(base + p, {
      method,
      headers,
      body: json === undefined ? undefined : JSON.stringify(json),
    });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const local = server.apiUrl;
  const { token } = (await call(local, '/auth/desktop', { method: 'POST' })).body;
  assert.ok(token, 'o PC local entra em modo desktop');

  // Por omissão o acesso pela rede está desligado e não há ficheiro.
  let st = (await call(local, '/system/network-access', { token })).body;
  assert.equal(st.lanConfigured, false);
  assert.equal(fs.existsSync(path.join(tmp, 'desktop-network.json')), false);

  // Ligar a partir do próprio PC grava a opção para o próximo arranque do Electron.
  const on = await call(local, '/system/network-access', { method: 'POST', json: { lan: true }, token });
  assert.equal(on.status, 200);
  assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'desktop-network.json'), 'utf8')).lan, true);
  st = (await call(local, '/system/network-access', { token })).body;
  assert.equal(st.lanConfigured, true);

  if (lanIp) {
    const remote = `http://${lanIp}:${server.port}/api`;
    // Vindo da rede: health mínimo, sem PID nem endereços.
    const h = (await call(remote, '/health')).body;
    assert.equal(h.ok, true);
    assert.equal(h.authMode, 'login');
    assert.equal(h.pid, undefined);
    assert.equal(h.network, undefined);
    // Mesmo com sessão de admin, nada de instalar, repor ou mudar a rede a partir de outro dispositivo.
    for (const [p, json] of [
      ['/update/install', {}],
      ['/update/stage', { fileName: 'x.slupdate', dataBase64: '' }],
      ['/update/rollback', {}],
      ['/backup/restore', { name: 'x' }],
      ['/system/network-access', { lan: false }],
      ['/system/open-data', {}],
    ]) {
      const r = await call(remote, p, { method: 'POST', json, token });
      assert.equal(r.status, 403, `${p} a partir da rede devia dar 403, deu ${r.status}`);
    }
  } else console.log('(sem IPv4 de rede: verificações remotas saltadas)');

  // Desligar volta a deixar só o PC local no próximo arranque.
  await call(local, '/system/network-access', { method: 'POST', json: { lan: false }, token });
  assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'desktop-network.json'), 'utf8')).lan, false);
  console.log('PASS desktop-network-access-smoke');
} finally {
  await server.stop();
  fs.rmSync(tmp, { recursive: true, force: true });
}
