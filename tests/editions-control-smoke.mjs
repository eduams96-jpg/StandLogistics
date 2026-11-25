import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWorkbook, budgetWorkbook } from '../app/edition-xlsx.mjs';

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'stand-editions-'));
process.env.STAND_DATA_DIR = path.join(temp, 'data');
process.env.STAND_BACKUP_DIR = path.join(temp, 'backups');
process.env.STAND_CONFIG_DIR = temp;
const { upsertRecord, getRecord, db } = await import('../app/db.mjs');
const { editionBudget, editionComparison, linkEdition, setEditionClosed } =
  await import('../app/operations-editions.mjs');
const { controlWorkspace, importControl, previewControl, setControlStatus } =
  await import('../app/control-workbook.mjs');
const { readControlWorkbook } = await import('../app/control-xlsx.mjs');

try {
  upsertRecord('fair', { id: 'old', name: 'MICAM - FEV', eventStart: '2026-02-19', isClosed: true });
  upsertRecord('fair', { id: 'new', name: 'MICAM - FEV 2027', eventStart: '2027-02-19' });
  upsertRecord('fair', { id: 'sept', name: 'MICAM - SET', eventStart: '2026-09-19' });
  linkEdition('new', 'old', 'tester');
  assert.throws(() => linkEdition('old', 'new', 'tester'), /preceder/);
  assert.equal(getRecord('fair', 'new').copiedFromFairId, 'old');

  const cost = {
    id: 'cost',
    fairId: 'old',
    category: 'Camiões',
    amount: 500,
    quantity: 5,
    unit: 'FTL',
    description: '=a & b',
  };
  upsertRecord('cost', { ...cost, amount: 999 });
  upsertRecord('fair_archive', {
    id: 'snap',
    fairId: 'old',
    closedAt: '2026-02-21',
    snapshot: {
      costs: [cost],
      budgets: [{ fairId: 'old', category: 'Camiões', amount: 600 }],
      invoices: [{ id: 'invoice', fairId: 'old', costId: 'cost', amount: 500, state: 'Paga' }],
    },
  });

  const report = editionComparison('new');
  assert.equal(report.previousFairId, 'old');
  assert.deepEqual(
    report.editions.map((row) => row.fairId),
    ['old', 'new'],
  );
  assert.equal(report.editions[0].source, 'fecho');
  assert.equal(report.editions[0].spent, 500);
  assert.equal(report.editions[0].paid, 500);
  assert.equal(report.editions[1].delta.spent, -500);
  assert.throws(() => editionBudget('new', 'sept'), /edition_reference_required/);

  const input = {
    dataBase64: createWorkbook([
      [
        'Controlo',
        [
          [],
          [],
          [
            '',
            'CAMIÃO - Carga',
            '2026-02-19',
            '1 FTL',
            0.5,
            '',
            '',
            '',
            'MICAM - FEV',
            '',
            '',
            'Passageiro Teste',
            '2026-02-19',
            'Porto',
            '',
            '',
            'MICAM - FEV',
          ],
          ['', 'CAMIÃO - Carga', '2026-02-19', '1 FTL', 0.5, '', '', '', 'MICAM - FEV'],
        ],
      ],
      ['Pagamentos Pendentes', [[], [], ['', 'MICAM + OUTRA', 'Hotel', 120, '2026-02-10', 'dados de teste']]],
      ['Transportes', [[], ['', 2026], ['', '', 'Transportadora'], ['', 'MICAM - FEV', 220]]],
    ]).toString('base64'),
  };
  const preview = previewControl(input);
  assert.equal(preview.rows.length, 5);
  assert.equal(preview.rows.filter((row) => row.kind === 'Camião').length, 2);
  assert.equal(preview.rows.find((row) => row.kind === 'Camião').time, '12:00');
  assert.equal(preview.rows.find((row) => row.group === 'payments').fairIds.length, 0);
  const selectedIds = preview.rows.map((row) => row.id);
  assert.throws(() => importControl({ ...input, selectedIds }, 'tester'), /valida/);
  assert.equal(controlWorkspace(true).agenda.length, 0);
  const matches = { 'MICAM + OUTRA / 2026': ['old', 'sept'] };
  assert.deepEqual(importControl({ ...input, matches, selectedIds }, 'tester'), { created: 5, skipped: 0 });
  assert.deepEqual(importControl({ ...input, matches, selectedIds }, 'tester'), { created: 0, skipped: 5 });
  const payment = controlWorkspace(true).payments[0];
  assert.equal(payment.paymentDetails, 'dados de teste');
  assert.deepEqual(payment.fairIds, ['old', 'sept']);
  assert.equal(payment.status, 'Por confirmar');
  assert.equal(controlWorkspace(false).payments[0].paymentDetails, undefined);
  assert.throws(() => setControlStatus(payment.id, 'inválido', 'tester'), /inválido/);
  assert.equal(setControlStatus(payment.id, 'Pendente', 'tester').status, 'Pendente');
  upsertRecord('truck', {
    id: 'native',
    fairId: 'old',
    loadingDate: '2026-02-12',
    arrivalDate: '2026-02-15',
  });
  assert.equal(controlWorkspace(true).agenda.filter((row) => row.sheet === 'Stand Logistics').length, 2);

  setEditionClosed('new', true, 'tester');
  const closed = editionComparison('new').editions.find((row) => row.fairId === 'new');
  assert.equal(closed.source, 'fecho');
  setEditionClosed('new', true, 'tester');
  assert.equal(
    editionComparison('new').editions.find((row) => row.fairId === 'new').snapshotId,
    closed.snapshotId,
  );
  setEditionClosed('new', false, 'tester');
  assert.equal(editionComparison('new').editions.find((row) => row.fairId === 'new').source, 'atual');

  const workbook = budgetWorkbook(editionBudget('new'));
  if (process.env.STAND_TEST_BUDGET_EXPORT) fs.writeFileSync(process.env.STAND_TEST_BUDGET_EXPORT, workbook);
  const parsed = readControlWorkbook(workbook.toString('base64'));
  assert.deepEqual([...parsed.sheets.keys()], ['Referência', 'Rubricas', 'Cotações de frete']);
  const line = parsed.sheets.get('Rubricas').find((row) => row.cells.B?.value === '=a & b');
  assert.equal(line.cells.B.formula, '');
  assert.equal(line.cells.F.value, '100');
  assert.equal(parsed.sheets.get('Cotações de frete')[1].cells.F.value, '220');

  if (process.env.STAND_TEST_CONTROL_XLSX) {
    const actual = fs.readFileSync(process.env.STAND_TEST_CONTROL_XLSX).toString('base64');
    const result = previewControl({ dataBase64: actual }).rows;
    const counts = Object.fromEntries(
      ['agenda', 'payments', 'quotes'].map((group) => [
        group,
        result.filter((row) => row.group === group).length,
      ]),
    );
    assert.deepEqual(counts, { agenda: 491, payments: 37, quotes: 140 });
    assert.equal(result.filter((row) => row.formula && row.amount !== null).length, 50);
    assert.equal(result.filter((row) => row.visualMark === 'Verde no Excel').length, 19);
    assert.equal(result.filter((row) => row.visualMark === 'Riscado').length, 11);
    console.log('Controlo.xlsx: 491 movimentos, 37 pagamentos e 140 células da matriz');
  }
  console.log('PASS editions-control-smoke');
} finally {
  db.close();
  fs.rmSync(temp, { recursive: true, force: true });
}
