// Arranca app/server.mjs como processo filho numa porta livre e espera pelo /api/health.
// Usado pelos testes e2e e pela verificação da migração com dados reais.
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..', '..');

export function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

export async function spawnServer({ dataDir, env = {} }) {
  const port = await freePort();
  const child = spawn(process.execPath, ['app/server.mjs'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      NODE_NO_WARNINGS: '1',
      STAND_PORT: String(port),
      STAND_HOST: '127.0.0.1',
      STAND_DATA_DIR: dataDir,
      STAND_DISABLE_EXTERNAL_BACKUP: '1',
      ...env,
    },
  });
  let logs = '';
  child.stdout.on('data', (d) => (logs += d));
  child.stderr.on('data', (d) => (logs += d));
  const baseUrl = `http://127.0.0.1:${port}`;
  const apiUrl = `${baseUrl}/api`;
  const exited = new Promise((resolve) => child.once('exit', resolve));

  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw Error(`O servidor terminou ao arrancar:\n${logs}`);
    try {
      if ((await fetch(`${apiUrl}/health`)).ok) break;
    } catch (error) {
      if (error.cause?.code === 'EACCES') {
        child.kill();
        throw new Error('Ligação ao servidor local recusada pelo ambiente de teste.', { cause: error });
      }
    }
    if (i === 149) {
      child.kill();
      throw Error(`O servidor não respondeu em 15 s:\n${logs}`);
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  return {
    port,
    baseUrl,
    apiUrl,
    logs: () => logs,
    async stop() {
      if (child.exitCode === null) {
        child.kill();
        await exited;
      }
    },
  };
}
