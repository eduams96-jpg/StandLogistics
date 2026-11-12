import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';
import {
  analyzePayablesAndMissingInvoices,
  formatPayablesSummaryText
} from '../public/modules/invoice-radar.js';

const root = path.resolve(import.meta.dirname, '..');
const financeCode = fs.readFileSync(path.join(root, 'public', 'modules', 'finance-ui.js'), 'utf8');
const procCode = fs.readFileSync(path.join(root, 'public', 'modules', 'procurement-ui.js'), 'utf8');

// 1. Verify UI buttons in Finance and Procurement pages
assert.ok(financeCode.includes('finInvoiceRadar'), 'finance-ui.js must include finInvoiceRadar button');
assert.ok(procCode.includes('procInvoiceRadar'), 'procurement-ui.js must include procInvoiceRadar button');

// 2. Test Payables & Missing Invoices analysis
const fairs = [{ id: 'f1', name: 'Batimat Paris 2026' }];
const suppliers = [
  { id: 's1', name: 'TransEuropa Lda' },
  { id: 's2', name: 'ExpoCarpintaria SA' }
];
const projects = [{ id: 'p1', fairId: 'f1', projectName: 'Stand Principal' }];
const costs = [
  { id: 'c1', fairId: 'f1', supplierId: 's1', category: 'Transporte', amount: 3200, costStage: 'Adjudicado', invoiceId: 'inv1' },
  { id: 'c2', fairId: 'f1', supplierId: 's2', category: 'Carpintaria', amount: 8500, costStage: 'Adjudicado' }, // Missing invoice!
  { id: 'c3', fairId: 'f1', supplierId: 's1', category: 'Empilhador', amount: 650, costStage: 'Gasto' } // Missing invoice!
];
const invoices = [
  { id: 'inv1', costId: 'c1', fairId: 'f1', supplierId: 's1', number: 'FT 2026/101', amount: 3200, dueDate: '2026-10-10', status: 'Validada' }, // Overdue
  { id: 'inv2', fairId: 'f1', supplierId: 's2', number: 'FT 2026/105', amount: 1500, dueDate: '2026-10-19', status: 'Recebida' }, // Due in 3 days
  { id: 'inv3', fairId: 'f1', supplierId: 's1', number: 'FT 2026/090', amount: 900, dueDate: '2026-10-01', status: 'Paga' } // Already paid
];

const report = analyzePayablesAndMissingInvoices({
  invoices,
  costs,
  fairs,
  suppliers,
  projects,
  today: '2026-10-16'
});

assert.strictEqual(report.overdueInvoices.length, 1, 'inv1 must be detected as overdue');
assert.strictEqual(report.overdueInvoices[0].id, 'inv1');
assert.strictEqual(report.overdueInvoices[0].daysToDue, -6);
assert.strictEqual(report.overdueTotal, 3200);

assert.strictEqual(report.dueSoonInvoices.length, 1, 'inv2 must be detected as due within 7 days');
assert.strictEqual(report.dueSoonInvoices[0].id, 'inv2');
assert.strictEqual(report.dueSoonInvoices[0].daysToDue, 3);
assert.strictEqual(report.dueSoonTotal, 1500);

assert.strictEqual(report.missingInvoices.length, 2, 'c2 and c3 must be detected as costs missing an invoice');
assert.strictEqual(report.missingInvoices[0].id, 'c2');
assert.strictEqual(report.missingInvoiceTotal, 9150);

const text = formatPayablesSummaryText(report);
assert.ok(text.includes('FT 2026/101'));
assert.ok(text.includes('FT 2026/105'));
assert.ok(text.includes('ExpoCarpintaria SA'));

console.log('invoice-radar smoke: ok');
