// Pesquisa global inclui os tipos operacionais (guias de transporte, checklist, camiões, alojamento, notas)
// e mostra-os com título próprio. O salto para a secção da ficha está no e2e ui-contracts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { searchResultPresentation } from '../public/modules/search-ui.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-spotlight-'));
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
const { db, upsertRecord, searchRecords } = await import('../app/db.mjs');
try {
  const items = {
    fair_transport_doc: {
      id: 'sp_d1',
      fairId: 'sp_f1',
      docType: 'Guia CMR',
      ref: 'Orquídea-CMR',
      plate: 'AA-22-BB',
    },
    fair_checklist: { id: 'sp_c1', fairId: 'sp_f1', title: 'Orquídea projetores', stage: 'Carga' },
    truck: { id: 'sp_t1', fairId: 'sp_f1', company: 'Orquídea Transportes', plate: 'ZZ-11-AA' },
    accommodation: { id: 'sp_a1', fairId: 'sp_f1', hotel: 'Hotel Orquídea' },
    note: { id: 'sp_n1', fairId: 'sp_f1', title: 'Nota Orquídea', text: 'ligar' },
  };
  upsertRecord('fair', { id: 'sp_f1', name: 'Feira Pesquisa' }, null, 'test');
  for (const [type, item] of Object.entries(items)) upsertRecord(type, item, null, 'test');
  const found = searchRecords('Orquídea', { limit: 60 });
  const types = new Set(found.map((x) => x.type));
  for (const type of Object.keys(items)) assert.ok(types.has(type), `pesquisa não encontra ${type}`);

  for (const [type, item] of Object.entries(items)) {
    const view = searchResultPresentation(type, item);
    assert.ok(view.title && /Orquídea/.test(view.title), `${type}: título sem o nome (${view.title})`);
  }
  assert.match(searchResultPresentation('fair_transport_doc', items.fair_transport_doc).meta, /AA-22-BB/);
  assert.match(searchResultPresentation('fair_checklist', items.fair_checklist).title, /^Checklist: /);
  console.log('PASS', JSON.stringify({ types: [...types].length }));
} finally {
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
