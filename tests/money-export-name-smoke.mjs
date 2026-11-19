// O CSV "Capa & Custos" leva no nome a data local, não a UTC (antes: texto de money/export.js no money-smoke).
// Às 12:00 UTC de 1/1/2027, em Kiritimati (UTC+14) já é dia 2 — o nome tem de dizer 2027-01-02.
import assert from 'node:assert/strict';

process.env.TZ = 'Pacific/Kiritimati';
const FIXED = Date.parse('2027-01-01T12:00:00Z');
const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...a) {
    super(...(a.length ? a : [FIXED]));
  }
  static now() {
    return FIXED;
  }
};
const downloads = [];
globalThis.document = {
  createElement: () => ({
    click() {
      downloads.push(this.download);
    },
  }),
};
globalThis.URL.createObjectURL = () => 'blob:x';
globalThis.URL.revokeObjectURL = () => {};
try {
  const { exportFairCapaAndCostsCsv } = await import('../public/modules/money/export.js');
  exportFairCapaAndCostsCsv({ id: 'f1', name: 'Expo' }, [], {});
  assert.equal(downloads.length, 1);
  assert.match(downloads[0], /_2027-01-02\.csv$/, `nome do ficheiro: ${downloads[0]}`);
  console.log('PASS', JSON.stringify({ file: downloads[0] }));
} finally {
  globalThis.Date = RealDate;
}
setTimeout(() => process.exit(process.exitCode || 0), 10);
