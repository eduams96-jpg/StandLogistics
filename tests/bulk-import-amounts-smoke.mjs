import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const tmp = path.resolve(import.meta.dirname, '.tmp-import-amounts');
assert(tmp.startsWith(path.resolve(import.meta.dirname) + path.sep));
fs.mkdirSync(tmp, { recursive: true });
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
process.env.STAND_BACKUP_DIR = path.join(tmp, 'backups');
process.env.STAND_DISABLE_EXTERNAL_BACKUP = '1';
const { db, upsertRecord, getRecord, listRecords } = await import('../app/db.mjs');
const { previewBulkImport, importBulk } = await import('../app/bulk-import.mjs');
const payload = (entity, amount, category = 'Amount') => ({
  entity,
  fileName: 'amounts.csv',
  dataBase64: Buffer.from(`Feira;Categoria;Valor\nAmount fair;${category};${amount}\n`).toString('base64'),
  mode: 'update',
});
try {
  upsertRecord('fair', { id: 'f', name: 'Amount fair' });
  for (const entity of ['budget', 'cost']) {
    upsertRecord(entity, { id: 'existing-' + entity, fairId: 'f', category: 'Amount', amount: 500 });
    for (const amount of ['', 'not-a-number', '1e999', 'Infinity', '12,3,4']) {
      const p = payload(entity, amount),
        preview = previewBulkImport(p);
      assert.equal(preview.valid, 0);
      assert.match(preview.rows[0].errors.join(','), /valor inválido/);
      const result = importBulk(p);
      assert.equal(result.updated, 0);
      assert.equal(result.imported, 0);
      assert.equal(result.errors.length, 1);
      assert.equal(getRecord(entity, 'existing-' + entity).amount, 500);
      assert.equal(listRecords(entity).length, 1);
    }
    let index = 0;
    for (const [amount, expected] of [
      ['0', 0],
      ['1.234,56', 1234.56],
      ['1 234,56', 1234.56],
      ['125.50', 125.5],
      ['-12,50', -12.5],
    ]) {
      const category = 'Valid format ' + index++;
      const p = payload(entity, amount, category);
      assert.equal(previewBulkImport(p).valid, 1);
      assert.equal(importBulk(p).imported, 1);
      assert.equal(listRecords(entity).find((x) => x.category === category).amount, expected);
    }
  }
  console.log(
    'PASS',
    JSON.stringify({
      invalidAmountsRefused: true,
      invalidUpdatesPreserveStoredValues: true,
      zeroAndExistingNumericFormatsPreserved: true,
    }),
  );
} finally {
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
