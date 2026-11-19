// Alertas do motor de automações para camiões, checklists, guias de transporte e sobreposições,
// com o motor real numa base temporária. Substitui as verificações de texto de app/automations.mjs dos
// antigos smart-alerts-smoke, conflict-radar-smoke e feedback-round4-v051 (budgetWarningPct).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { addDays, localDay } from '../public/modules/fair-status/text.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-automations-alerts-'));
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
const { db, upsertRecord } = await import('../app/db.mjs');
const { deriveAutomationEvents, automationRules } = await import('../app/automations.mjs');

const today = localDay();
const put = (type, item) => upsertRecord(type, item, null, 'test');
const fair = (id, name, start, days = 4) =>
  put('fair', {
    id,
    name,
    state: 'Em preparação',
    buildStart: addDays(today, start),
    eventStart: addDays(today, start + 1),
    eventEnd: addDays(today, start + days - 1),
    dismantleEnd: addDays(today, start + days),
  });

try {
  assert.equal(automationRules().budgetWarningPct, 85, 'aviso de orçamento por omissão aos 85%');

  // Camião sem matrícula nem motorista numa feira que começa daqui a 5 dias.
  fair('aa_f1', 'Feira Camião', 5);
  put('truck', { id: 'aa_t1', fairId: 'aa_f1', company: 'TransNorte' });
  // Checklist de carga por conferir a 2 dias do início.
  fair('aa_f2', 'Feira Checklist', 40);
  fair('aa_f3', 'Feira Carga', 2);
  put('fair_checklist', { id: 'aa_c1', fairId: 'aa_f3', title: 'Projetores', checked: false });
  put('fair_checklist', { id: 'aa_c2', fairId: 'aa_f3', title: 'Berbequins', checked: true });
  // Guia de transporte que caduca daqui a 3 dias.
  put('fair_transport_doc', {
    id: 'aa_d1',
    fairId: 'aa_f2',
    docType: 'CMR',
    ref: 'CMR-9',
    validUntil: addDays(today, 3),
  });
  // Duas feiras ao mesmo tempo com a mesma pessoa e o mesmo camião (matrícula escrita de outra forma).
  fair('aa_f4', 'Feira Paris', 60, 8);
  fair('aa_f5', 'Feira Milão', 63, 8);
  put('worker', { id: 'aa_w1', name: 'Carlos Montador' });
  put('fair_team', { id: 'aa_m1', fairId: 'aa_f4', workerId: 'aa_w1' });
  put('fair_team', { id: 'aa_m2', fairId: 'aa_f5', workerId: 'aa_w1' });
  put('truck', { id: 'aa_t4', fairId: 'aa_f4', company: 'TransEur', plate: 'AA-11-BB', driver: 'Rui' });
  put('truck', { id: 'aa_t5', fairId: 'aa_f5', company: 'TransEur', plate: 'AA 11 BB', driver: 'Rui' });

  // Tarefas: quem trata aparece no alerta; "Não aplicável" não gera alerta (antigo ux-review-v047).
  put('task', {
    id: 'aa_k1',
    fairId: 'aa_f2',
    title: 'Pedir licença',
    due: addDays(today, 1),
    state: 'Por fazer',
    handledBy: 'Cliente',
  });
  put('task', {
    id: 'aa_k2',
    fairId: 'aa_f2',
    title: 'Tarefa dispensada',
    due: addDays(today, 1),
    state: 'Não aplicável',
  });
  const events = deriveAutomationEvents();
  const find = (re) => events.filter((e) => re.test(e.title));

  const truck = find(/^Camião sem matrícula e motorista\/condutor · Feira Camião/);
  assert.equal(truck.length, 1, 'camião sem dados');
  assert.equal(truck[0].fairId, 'aa_f1');
  assert.equal(truck[0].type, 'travel');

  const checklist = find(/^Checklist de carga incompleta \(1 itens\) · Feira Carga/);
  assert.equal(checklist.length, 1, 'checklist pendente (só os itens por conferir)');
  assert.equal(checklist[0].type, 'task');
  assert.equal(
    find(/Checklist de carga incompleta.*Feira Checklist/).length,
    0,
    'feira longe: sem alerta de checklist',
  );

  const transDoc = find(/^Doc\. Transporte a expirar · CMR/);
  assert.equal(transDoc.length, 1, 'guia de transporte a expirar');
  assert.equal(transDoc[0].type, 'document');
  assert.match(transDoc[0].meta, /Ref: CMR-9/);

  const worker = find(/^Sobreposição de Feiras · Carlos Montador/);
  assert.equal(worker.length, 1, 'pessoa em duas feiras ao mesmo tempo');
  assert.equal(worker[0].severity, 'critical');
  assert.equal(worker[0].workerId, 'aa_w1');

  const plate = find(/^Camião em 2 feiras simultâneas · AA[- ]11[- ]BB/);
  assert.equal(plate.length, 1, 'mesmo camião em duas feiras ao mesmo tempo');
  assert.equal(plate[0].severity, 'critical');

  console.log(
    'PASS',
    JSON.stringify({
      events: events.length,
      truck: 1,
      checklist: 1,
      transDoc: 1,
      workerOverlap: 1,
      truckOverlap: 1,
    }),
  );
} finally {
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
