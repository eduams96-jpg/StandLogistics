// O mesmo modelo "O que falta" em todo o lado: Hoje (command-center) e resumo semanal
// mostram o mesmo semáforo e as mesmas pendências que fairStatus calcula para a ficha.
import { e2e, assert } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';
import { fairStatus } from '../../public/modules/fair-status/index.js';

const today = new Date().toISOString().slice(0, 10);
const relevant = (s) => s.pendencias.filter((p) => p.gravidade !== 'info');

await e2e('Mesmos números: Hoje e resumo semanal', async ({ api }) => {
  const { fairId } = await seedDemoFair(api);
  const ws = await api.call(`/fairs/${fairId}/workspace`);
  for (const type of ['fair_attendance', 'fair_checklist', 'fair_closeout', 'fair_transport_doc']) {
    assert(Array.isArray(ws[type]), `O workspace da feira não traz ${type}`);
  }
  const status = fairStatus(ws, { today });

  const row = (await api.call('/operations/command-center')).fairs.find(
    (f) => String(f.fairId) === String(fairId),
  );
  assert(row?.status, 'A linha do Hoje não traz status');
  assert(row.status.semaforo.estado === status.semaforo.estado, `Semáforo: ${row.status.semaforo.estado}`);
  assert(row.status.pendencias === relevant(status).length, `Pendências: ${row.status.pendencias}`);
  assert(row.score === status.preparacao.pct, `Preparação no Hoje: ${row.score} ≠ ${status.preparacao.pct}`);

  const weekly = (await api.call('/automations/weekly-preview')).text;
  const block = weekly.slice(weekly.indexOf('Feira Demonstração Ação'));
  for (const p of relevant(status).slice(0, 6)) {
    assert(block.includes(p.texto), `Resumo semanal sem "${p.texto}":\n${block.slice(0, 600)}`);
  }
  if (relevant(status).length > 6) assert(/e mais \d+/.test(block), 'Resumo sem "e mais N"');
});
