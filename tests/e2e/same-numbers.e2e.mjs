// O mesmo modelo "O que falta" em todo o lado: Hoje (command-center) e resumo semanal
// mostram o mesmo semáforo e as mesmas pendências que fairStatus calcula para a ficha.
import { e2e, assert } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';
import { fairStatus } from '../../public/modules/fair-status/index.js';
import { localDay } from '../../public/modules/fair-status/text.js';

const today = localDay();
const relevant = (s) => s.pendencias.filter((p) => p.gravidade !== 'info');

await e2e('Mesmos números: Hoje e resumo semanal', async ({ api }) => {
  const { fairId } = await seedDemoFair(api);
  // Uma tarefa "Não aplicável" não pode contar como aberta em lado nenhum (revisão final v0.53).
  await api.call('/records/task', {
    method: 'POST',
    json: { fairId, title: 'Rigging', state: 'Não aplicável' },
  });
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
  // Contagens que o cartão do Hoje mostra: as do modelo (1 tarefa aberta, 2 bilhetes, Capa sem as N/A).
  assert(row.openPoints === 1, `Tarefas abertas no Hoje: ${row.openPoints}`);
  assert(row.pendingTravel === 2, `Bilhetes no Hoje: ${row.pendingTravel}`);
  const capaOpen = status.pendencias.filter(
    (p) => p.area === 'capa' && String(p.ref).startsWith('def:'),
  ).length;
  assert(row.capaTotal - row.capaDone === capaOpen, `Capa no Hoje: ${row.capaDone}/${row.capaTotal}`);

  const weekly = (await api.call('/automations/weekly-preview')).text;
  const block = weekly.slice(weekly.indexOf('Feira Demonstração Ação'));
  for (const p of relevant(status).slice(0, 6)) {
    assert(block.includes(p.texto), `Resumo semanal sem "${p.texto}":\n${block.slice(0, 600)}`);
  }
  if (relevant(status).length > 6) assert(/e mais \d+/.test(block), 'Resumo sem "e mais N"');
});
