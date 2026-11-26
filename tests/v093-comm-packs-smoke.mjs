// Pacote por pessoa (Comunicação, v0.93 2C): que documentos vão para quem.
import assert from 'node:assert/strict';
import {
  DOC_KINDS,
  DOC_KIND_LABELS,
  docKindOf,
  packForPerson,
  packView,
  waPhone,
} from '../public/modules/comm-packs.js';

assert.deepEqual(DOC_KINDS, ['boarding', 'voucher', 'pass', 'info', 'plan', 'other']);
assert.deepEqual(
  DOC_KINDS.map((k) => DOC_KIND_LABELS[k]),
  ['Cartão de embarque', 'Voucher hotel', 'Passe de feira', 'Info da feira', 'Planta do stand', 'Outros'],
);

// Tipo do anexo: categoria explícita primeiro; anexos antigos pelo registo a que pertencem.
assert.equal(docKindOf({ entity_type: 'travel', category: null }), 'boarding');
assert.equal(docKindOf({ entity_type: 'accommodation' }), 'voucher');
assert.equal(docKindOf({ entity_type: 'fair', category: 'Credencial / Acesso' }), 'pass');
assert.equal(docKindOf({ entity_type: 'project', category: 'Planta' }), 'plan');
assert.equal(docKindOf({ entity_type: 'fair', category: 'Documento da Feira' }), 'info');
assert.equal(docKindOf({ entity_type: 'fair', category: 'Fatura / Comprovativo' }), 'other');
assert.equal(docKindOf({ entity_type: 'travel', category: 'Voucher hotel' }), 'voucher');
assert.equal(docKindOf({ entity_type: 'travel', category: 'pass' }), 'pass');
assert.equal(docKindOf({ entity_type: 'fair', category: 'Reserva / Viagem' }), 'boarding');
assert.equal(docKindOf({ entity_type: 'fair', category: 'Alojamento' }), 'voucher');
assert.equal(docKindOf({}), 'other');
assert.equal(docKindOf({ entity_type: 'fair', category: 'constructor' }), 'other');
// Faturas/contratos/propostas nunca passam por cartão/voucher (R7: preços só para quem estão marcados).
for (const category of ['Fatura / Comprovativo', 'Contrato', 'Proposta / Orçamento', 'Qualquer outra'])
  for (const entity_type of ['travel', 'accommodation'])
    assert.equal(docKindOf({ entity_type, category }), 'other', category + ' em ' + entity_type);
// Categorias que querem dizer «o documento da reserva»: mantêm o tipo do registo.
assert.equal(docKindOf({ entity_type: 'travel', category: 'Documento' }), 'boarding');
assert.equal(docKindOf({ entity_type: 'accommodation', category: 'Documento' }), 'voucher');
assert.equal(docKindOf({ entity_type: 'travel', category: 'Reserva / Viagem' }), 'boarding');
assert.equal(docKindOf({ entity_type: 'accommodation', category: 'Reserva / Viagem' }), 'voucher');
assert.equal(docKindOf({ entity_type: 'accommodation', category: 'Alojamento' }), 'voucher');
assert.equal(docKindOf({ entity_type: 'fair', category: 'Documento' }), 'other');
assert.equal(docKindOf({ entity_type: 'travel', category: 'Outro' }), 'other');

const fair = {
  id: 'f1',
  name: 'Fruit Logistica',
  city: 'Berlim',
  country: 'Alemanha',
  address: 'Messedamm 22',
  buildStart: '2027-02-01',
  buildEnd: '2027-02-03',
  eventStart: '2027-02-04',
  eventEnd: '2027-02-06',
};
const travels = [
  {
    id: 't1',
    fairId: 'f1',
    type: 'Voo Ida',
    date: '2027-01-31',
    time: '07:10',
    from: 'Lisboa',
    to: 'Berlim',
    flightNumber: 'TP542',
    workerIds: ['A', 'B'],
  },
  { id: 't2', fairId: 'f1', type: 'Voo Volta', date: '2027-02-07', workerId: 'C' },
];
const stays = [
  {
    id: 's1',
    fairId: 'f1',
    hotel: 'Hotel Spree',
    checkin: '2027-01-31',
    checkout: '2027-02-07',
    rooms: [{ workerIds: ['A'] }, { workerIds: ['C'] }],
  },
];
const team = [
  { fairId: 'f1', workerId: 'A', role: 'Chefe de Equipa' },
  { fairId: 'f1', workerId: 'B', role: '' },
];
const workers = [
  { id: 'A', name: 'Alberto Santos', phone: '+351 911 111 111', email: 'alberto@x.pt' },
  { id: 'B', name: 'Bruno Lima' },
];
const att = (id, extra) => ({ id, file_name: id + '.pdf', archived: 0, created_at: '2026-11-01', ...extra });
const attachments = [
  att('boardShared', { entity_type: 'travel', entity_id: 't1' }),
  att('boardB', { entity_type: 'travel', entity_id: 't1', worker_id: 'B' }),
  att('boardC', { entity_type: 'travel', entity_id: 't2' }),
  att('flightInvoice', { entity_type: 'travel', entity_id: 't1', category: 'Fatura / Comprovativo' }),
  att('hotel', { entity_type: 'accommodation', entity_id: 's1' }),
  att('plan', { entity_type: 'project', entity_id: 'p1', fair_id: 'f1', category: 'Planta' }),
  att('invoice', { entity_type: 'fair', entity_id: 'f1', fair_id: 'f1', category: 'Fatura / Comprovativo' }),
  att('ownOther', { entity_type: 'fair', entity_id: 'f1', fair_id: 'f1', worker_id: 'A', category: 'Outro' }),
  att('archived', { entity_type: 'travel', entity_id: 't1', archived: 1 }),
  // Ficha de outra pessoa / de um fornecedor com fair_id mas sem worker_id: nunca vai para a equipa.
  att('passOfB', { entity_type: 'worker', entity_id: 'B', fair_id: 'f1', category: 'Credencial / Acesso' }),
  att('supplierPass', {
    entity_type: 'supplier',
    entity_id: 'sup1',
    fair_id: 'f1',
    category: 'Credencial / Acesso',
  }),
];
const base = { fair, travels, stays, attachments, team, workers };
const ids = (pack) => pack.items.map((x) => x.attId);

// Voo de 2 pessoas com 1 anexo sem worker_id: conta para A e para B. O anexo com worker_id de B só vai para B.
const a = packForPerson({ ...base, workerId: 'A' });
const b = packForPerson({ ...base, workerId: 'B' });
assert.ok(ids(a).includes('boardShared'));
assert.ok(ids(b).includes('boardShared'));
assert.ok(!ids(a).includes('boardB'));
assert.ok(ids(b).includes('boardB'));
assert.ok(!ids(a).includes('boardC'), 'voo de outra pessoa não entra');
assert.ok(
  !ids(a).includes('flightInvoice') && !ids(b).includes('flightInvoice'),
  'fatura do voo para ninguém',
);
assert.ok(!ids(a).includes('archived'));
// Hotel: A está num quarto; B não está no alojamento.
assert.ok(ids(a).includes('hotel'));
assert.ok(!ids(b).includes('hotel'));
// Da feira: planta para todos; faturas da feira nunca vão para a equipa; «Outros» só os da pessoa.
assert.ok(ids(a).includes('plan') && ids(b).includes('plan'));
assert.ok(!ids(a).includes('invoice') && !ids(b).includes('invoice'));
assert.ok(ids(a).includes('ownOther') && !ids(b).includes('ownOther'));
assert.ok(!ids(a).includes('passOfB') && ids(b).includes('passOfB'));
assert.ok(!ids(a).includes('supplierPass') && !ids(b).includes('supplierPass'));
const item = a.items.find((x) => x.attId === 'boardShared');
assert.deepEqual(item, {
  attId: 'boardShared',
  kind: 'boarding',
  label: 'Cartão de embarque',
  fileName: 'boardShared.pdf',
});
// Ordem pela lista de tipos.
assert.deepEqual(
  a.items.map((x) => x.kind),
  ['boarding', 'voucher', 'plan', 'other'],
);

// include sem voucher: sem voucher e missing não o lista.
const noVoucher = packForPerson({
  ...base,
  workerId: 'A',
  include: new Set(['boarding', 'pass', 'info', 'plan']),
});
assert.ok(!noVoucher.items.some((x) => x.kind === 'voucher'));
assert.ok(!noVoucher.missing.includes('voucher'));
// Sem anexo de passe com pass incluído: missing contém pass. info nunca falta (é gerada).
assert.ok(noVoucher.missing.includes('pass'));
assert.ok(!noVoucher.missing.includes('info'));
assert.ok(!a.missing.includes('info'));
// B não tem hotel: falta o voucher.
assert.ok(b.missing.includes('voucher'));

// exclude tira um anexo concreto.
const ex = packForPerson({ ...base, workerId: 'A', exclude: new Set(['plan']) });
assert.ok(!ids(ex).includes('plan'));
assert.ok(ex.missing.includes('plan'));
// Também aceita arrays (corpo JSON do pedido).
const arr = packForPerson({ ...base, workerId: 'A', include: ['boarding'], exclude: ['boardShared'] });
assert.deepEqual(ids(arr), []);
assert.deepEqual(arr.missing, ['boarding']);

// Info da feira: feira, datas por fase, morada, voos e hotel da pessoa, contacto do responsável.
const info = b.info.lines.join('\n');
assert.match(info, /Fruit Logistica/);
assert.match(info, /Montagem: 01\/02\/2027 a 03\/02\/2027/);
assert.match(info, /Feira: 04\/02\/2027 a 06\/02\/2027/);
assert.match(info, /Messedamm 22/);
assert.match(info, /TP542/);
assert.match(info, /Lisboa → Berlim/);
assert.doesNotMatch(info, /Voo Volta/, 'voo de outra pessoa não entra na info');
assert.doesNotMatch(info, /Hotel Spree/, 'B não está no hotel');
assert.match(info, /Responsável: Alberto Santos · \+351 911 111 111 · alberto@x\.pt/);
assert.match(a.info.lines.join('\n'), /Hotel Spree.*31\/01\/2027.*07\/02\/2027/);

// Robusto com dados em falta.
const empty = packForPerson({ workerId: 'Z' });
assert.deepEqual(empty.items, []);
assert.ok(Array.isArray(empty.info.lines));

// Telefone para o wa.me: só dígitos; número português de 9 dígitos ganha o 351.
assert.equal(waPhone('912 345 678'), '351912345678');
assert.equal(waPhone('+351 912-345-678'), '351912345678');
assert.equal(waPhone('00351912345678'), '351912345678');
assert.equal(waPhone('+33 6 12 34 56 78'), '33612345678');
assert.equal(waPhone('213456789'), '351213456789');
assert.equal(waPhone(''), '');
assert.equal(waPhone(null), '');
assert.equal(waPhone('abc'), '');

// Vista de uma pessoa no ecrã: verdes (vão), retirados (tirados à mão), laranja (faltam ou ilegíveis).
const pv = {
  items: [
    { attId: 'b1', kind: 'boarding', label: 'Cartão de embarque', fileName: 'b.pdf' },
    { attId: 'v1', kind: 'voucher', label: 'Voucher hotel', fileName: 'v.png' },
    {
      attId: 'x1',
      kind: 'pass',
      label: 'Passe de feira',
      fileName: 'p.pdf',
      unreadable: 'ficheiro em falta',
    },
    { attId: 'o1', kind: 'other', label: 'Outros', fileName: 'o.pdf' },
  ],
};
const v1 = packView(pv, { include: DOC_KINDS, exclude: [] });
assert.deepEqual(
  v1.found.map((x) => x.attId),
  ['b1', 'v1', 'o1'],
);
assert.equal(v1.info, true);
// O passe ilegível conta como em falta (com o motivo); planta não existe; info e outros nunca «faltam».
assert.deepEqual(
  v1.missing.map((m) => [m.kind, m.reason || '']),
  [
    ['pass', 'p.pdf: ficheiro em falta'],
    ['plan', ''],
  ],
);
const v2 = packView(pv, { include: ['boarding', 'pass', 'info'], exclude: ['b1'], noInfo: true });
assert.deepEqual(v2.found, []);
assert.deepEqual(
  v2.removed.map((x) => x.attId),
  ['b1'],
);
assert.equal(v2.info, false);
assert.deepEqual(
  v2.missing.map((m) => m.kind),
  ['boarding', 'pass'],
);
// Ficheiros que o servidor saltou ao gerar o PDF passam a «em falta».
const v3 = packView(pv, { include: ['boarding'], skipped: [{ id: 'b1', reason: 'PDF protegido' }] });
assert.deepEqual(v3.found, []);
assert.deepEqual(v3.missing, [
  { kind: 'boarding', label: 'Cartão de embarque', reason: 'b.pdf: PDF protegido' },
]);

console.log('PASS v093-comm-packs-smoke');
