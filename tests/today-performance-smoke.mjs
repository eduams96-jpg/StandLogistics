// O Hoje monta o workspace de cada feira para o modelo "O que falta": com 30 feiras preenchidas
// tem de responder em menos de 2 s.
import { startServer } from './e2e/helpers/server.mjs';
import { apiClient } from './e2e/helpers/session.mjs';
import { seedDemoFair } from './e2e/helpers/demo-fair.mjs';

const server = await startServer({ name: 'today-performance' });
try {
  const api = await apiClient(server);
  for (let i = 0; i < 30; i++) await seedDemoFair(api);
  await api.call('/operations/command-center'); // aquece
  const t0 = performance.now();
  const center = await api.call('/operations/command-center');
  const ms = Math.round(performance.now() - t0);
  if (center.fairs.length < 30) throw Error(`Só ${center.fairs.length} feiras no Hoje`);
  if (!center.fairs.every((f) => f.status?.semaforo)) throw Error('Linhas do Hoje sem status do modelo');
  if (ms >= 2000) throw Error(`Hoje demorou ${ms} ms com 30 feiras (máx. 2000)`);
  console.log(`PASS today-performance-smoke (${ms} ms)`);
} finally {
  await server.stop();
}
