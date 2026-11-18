// GET /api/areas/overview: resumo por feira de pessoas e transporte (mesmo modelo da ficha).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnServer } from '../tools/lib/spawn-server.mjs';
import { addDays, localDay } from '../public/modules/fair-status/text.js';

const today = localDay();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-area-overview-'));
let server;
try {
  server = await spawnServer({
    dataDir: path.join(tmp, 'data'),
    env: {
      STAND_TEST_AUTOCREATE_ADMIN: '1',
      STAND_BACKUP_DIR: path.join(tmp, 'backups'),
      STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
    },
  });
  const login = fs.readFileSync(path.join(tmp, 'login.txt'), 'utf8');
  const email = login.match(/Email: (.+)/)[1].trim();
  const password = login.match(/Password: (.+)/)[1].trim();
  let token = '';
  const call = async (p, json) => {
    const r = await fetch(server.apiUrl + p, {
      method: json ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: json ? JSON.stringify(json) : undefined,
    });
    const b = await r.json();
    assert.ok(r.ok, `${p} ${r.status} ${JSON.stringify(b)}`);
    return b;
  };
  assert.equal((await fetch(server.apiUrl + '/areas/overview')).status, 401);
  token = (await call('/auth/login', { email, password })).token;
  const put = async (rows) => {
    for (const [type, item] of rows) await call(`/records/${type}`, item);
  };
  const overview = () => call('/areas/overview');

  // Sem feiras
  const none = await overview();
  assert.equal(none.ok, true);
  assert.equal(none.today, today);
  assert.deepEqual(none.fairs, []);

  // Feira ativa com 2 pessoas, uma com ida e sem volta
  const dates = (n, len = 3) => ({
    buildStart: addDays(today, n),
    eventStart: addDays(today, n + 2),
    eventEnd: addDays(today, n + 2 + len),
    dismantleEnd: addDays(today, n + 3 + len),
  });
  await put([
    ['fair', { id: 'ao_f1', name: 'Feira Ativa', ...dates(10) }],
    ['worker', { id: 'ao_w1', name: 'Ana' }],
    ['worker', { id: 'ao_w2', name: 'Bruno' }],
    ['fair_team', { id: 'ao_t1', fairId: 'ao_f1', workerId: 'ao_w1' }],
    ['fair_team', { id: 'ao_t2', fairId: 'ao_f1', workerId: 'ao_w2' }],
    [
      'travel',
      {
        id: 'ao_v1',
        fairId: 'ao_f1',
        type: 'Voo Ida',
        date: addDays(today, 9),
        workerIds: ['ao_w1'],
        passengerStatus: { ao_w1: 'Confirmada / Emitida' },
      },
    ],
  ]);
  let o = await overview();
  assert.equal(o.fairs.length, 1);
  let f = o.fairs[0];
  assert.equal(f.id, 'ao_f1');
  assert.equal(f.name, 'Feira Ativa');
  assert.equal(f.start, addDays(today, 10));
  assert.equal(f.end, addDays(today, 16));
  assert.equal(f.fase, 'preparar');
  assert.equal(f.people.pessoas, 2);
  assert.equal(f.people.semIda, 1);
  // totais.semVolta conta toda a gente sem voo de volta (como a ficha), desde que alguém tenha ida.
  assert.equal(f.people.semVolta, 2);
  assert.equal(f.people.passesPorEmitir, 2);
  assert.equal(f.people.foraDaEquipa, 0);
  assert.deepEqual(Object.keys(f.people).sort(), [
    'documentosEmFalta',
    'foraDaEquipa',
    'passesPorEmitir',
    'pessoas',
    'semAlojamento',
    'semIda',
    'semQuarto',
    'semVolta',
  ]);
  assert.equal(f.transport.ida.estado, 'sem_transporte');
  assert.equal(f.transport.ida.texto, 'Sem transporte');
  assert.equal(f.transport.custoADobrar, false);

  // Nenhuma ida: semVolta fica a 0
  await call('/records/travel', { id: 'ao_v1', fairId: 'ao_f1', archived: true, workerIds: [] });
  f = (await overview()).fairs[0];
  assert.equal(f.people.semIda, 2);
  assert.equal(f.people.semVolta, 0);

  // Filtros de feira e ordem pelo início
  await put([
    ['fair', { id: 'ao_closed', name: 'Encerrada', isClosed: true, ...dates(1) }],
    ['fair', { id: 'ao_old', name: 'Acabou ha 10 dias', ...dates(-20, 2) }],
    ['fair', { id: 'ao_nodates', name: 'Sem datas' }],
    [
      'fair',
      {
        id: 'ao_recent',
        name: 'Acabou ha 5 dias',
        buildStart: addDays(today, -12),
        eventStart: addDays(today, -8),
        eventEnd: addDays(today, -6),
        dismantleEnd: addDays(today, -5),
      },
    ],
    ['fair', { id: 'ao_arch', name: 'Arquivada', archived: true, ...dates(2) }],
    ['fair', { id: 'ao_soon', name: 'Mais cedo', ...dates(3) }],
  ]);
  const ids = (await overview()).fairs.map((x) => x.id);
  assert.deepEqual(ids, ['ao_recent', 'ao_soon', 'ao_f1']);
  assert.equal((await overview()).fairs[0].fase, 'fechar');

  // Fixture Exporiva: cotação adjudicada (volta incluída) e camião vazio
  await put([
    ['fair', { id: 'ao_ex', name: 'Exporiva', ...dates(30) }],
    [
      'fair_transport_doc',
      {
        id: 'ao_q1',
        fairId: 'ao_ex',
        docType: 'freight_quote',
        carrier: 'teste',
        status: 'Adjudicada',
        exportPrice: 1750,
        importPrice: 0,
        route: 'Riva (Exportação e Importação)',
      },
    ],
    ['truck', { id: 'ao_t', fairId: 'ao_ex', company: '', status: 'Em Cotação' }],
  ]);
  const ex = (await overview()).fairs.find((x) => x.id === 'ao_ex');
  // pt-PT não agrupa milhares com 4 dígitos: 1750,00 €
  assert.equal(ex.transport.ida.texto.replace(/\s/g, ' '), '✓ teste 1750,00 €');
  assert.equal(ex.transport.ida.via, 'cotacao');
  assert.equal(ex.transport.ida.transportadora, 'teste');
  assert.equal(ex.transport.ida.valor, 1750);
  assert.equal(ex.transport.volta.estado, 'adjudicado');
  assert.match(ex.transport.volta.texto, /\(incluída\)/);
  assert.equal(ex.transport.semMatricula, 1);
} finally {
  await server?.stop();
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log('area-overview-smoke OK');
