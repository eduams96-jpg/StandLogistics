// Arranca o servidor real (app/server.mjs) numa pasta de dados temporária, numa porta livre.
import fs from 'node:fs';
import path from 'node:path';
import { spawnServer } from '../../../tools/lib/spawn-server.mjs';

const root = path.resolve(import.meta.dirname, '..', '..', '..');

export async function startServer({ name }) {
  const tmp = path.join(root, 'tests', `.tmp-e2e-${name}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const loginFile = path.join(tmp, 'login.txt');
  const server = await spawnServer({
    dataDir: path.join(tmp, 'data'),
    env: {
      STAND_TEST_AUTOCREATE_ADMIN: '1',
      STAND_BACKUP_DIR: path.join(tmp, 'backups'),
      STAND_LOGIN_FILE: loginFile,
    },
  });
  const txt = fs.readFileSync(loginFile, 'utf8');
  const login = {
    email: txt.match(/Email: (.+)/)[1].trim(),
    password: txt.match(/Password: (.+)/)[1].trim(),
  };
  return {
    ...server,
    dataDir: path.join(tmp, 'data'),
    login,
    async stop() {
      await server.stop();
      if (process.env.STAND_KEEP_TEST_DATA !== '1') fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
}
