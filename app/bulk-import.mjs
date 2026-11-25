import { inflateRawSync } from 'node:zlib';
import { listRecords, getRecord, upsertRecord } from './db.mjs';

const clean = (s) => String(s ?? '').trim();
const norm = (s) =>
  clean(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const num = (v) => {
  const s = clean(v)
    .replace(/\s/g, '')
    .replace(/\.(?=\d{3}(?:\D|$))/g, '')
    .replace(',', '.');
  const n = s ? Number(s) : NaN;
  return Number.isFinite(n) ? n : NaN;
};
const bool = (v) => ['1', 'true', 'sim', 'yes', 'y', 'x'].includes(norm(v));
const date = (v) => {
  const s = clean(v);
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  let m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const n = Number(s);
  if (Number.isFinite(n) && n > 20000 && n < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
    return d.toISOString().slice(0, 10);
  }
  return s;
};
const splitList = (v) =>
  clean(v)
    .split(/[,;|]/)
    .map((x) => x.trim())
    .filter(Boolean);

export function decodeXml(s) {
  return String(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}
function parseDelimited(text) {
  text = String(text || '').replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/)[0] || '',
    candidates = ['\t', ';', ','];
  const delimiter = candidates.map((d) => [d, first.split(d).length - 1]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [],
    cell = '',
    quote = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quote = false;
      else cell += ch;
    } else {
      if (ch === '"') quote = true;
      else if (ch === delimiter) {
        row.push(cell);
        cell = '';
      } else if (ch === '\n') {
        row.push(cell.replace(/\r$/, ''));
        rows.push(row);
        row = [];
        cell = '';
      } else cell += ch;
    }
  }
  if (cell.length || row.length) {
    row.push(cell.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => clean(x) !== ''));
}
export function zipEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--)
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error('xlsx_zip_invalid');
  const count = buf.readUInt16LE(eocd + 10),
    central = buf.readUInt32LE(eocd + 16),
    out = new Map();
  let p = central;
  let expanded = 0;
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('xlsx_central_invalid');
    const method = buf.readUInt16LE(p + 10),
      compressed = buf.readUInt32LE(p + 20),
      size = buf.readUInt32LE(p + 24),
      fn = buf.readUInt16LE(p + 28),
      ex = buf.readUInt16LE(p + 30),
      cm = buf.readUInt16LE(p + 32),
      local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + fn).toString('utf8');
    const lfn = buf.readUInt16LE(local + 26),
      lex = buf.readUInt16LE(local + 28),
      start = local + 30 + lfn + lex,
      data = buf.subarray(start, start + compressed);
    expanded += size;
    if (size > 32 * 1024 * 1024 || expanded > 96 * 1024 * 1024 || data.length !== compressed)
      throw new Error('xlsx_zip_limit');
    const decoded =
      method === 0 ? data : method === 8 ? inflateRawSync(data, { maxOutputLength: size || 1 }) : null;
    if (decoded && decoded.length !== size) throw new Error('xlsx_zip_invalid');
    out.set(name, decoded);
    p += 46 + fn + ex + cm;
  }
  return out;
}
function columnIndex(ref = 'A1') {
  const letters = (ref.match(/[A-Z]+/i) || ['A'])[0].toUpperCase();
  let n = 0;
  for (const c of letters) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}
function parseXlsx(buf) {
  const z = zipEntries(buf),
    ss = [];
  const sx = z.get('xl/sharedStrings.xml')?.toString('utf8') || '';
  for (const m of sx.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    const parts = [...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => decodeXml(x[1]));
    ss.push(parts.join(''));
  }
  let sheet = z.get('xl/worksheets/sheet1.xml');
  if (!sheet) {
    const key = [...z.keys()].find((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k));
    sheet = key ? z.get(key) : null;
  }
  if (!sheet) throw new Error('xlsx_sheet_missing');
  const xml = sheet.toString('utf8'),
    rows = [];
  for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const cm of rm[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cm[1],
        body = cm[2],
        ref = (attrs.match(/\br="([^"]+)"/) || [])[1] || 'A1',
        type = (attrs.match(/\bt="([^"]+)"/) || [])[1] || '',
        idx = columnIndex(ref);
      let value = '';
      if (type === 'inlineStr') {
        value = decodeXml([...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(''));
      } else {
        const v = (body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/) || [])[1] || '';
        value = type === 's' ? (ss[Number(v)] ?? '') : decodeXml(v);
      }
      row[idx] = value;
    }
    rows.push(row.map((x) => x ?? ''));
  }
  return rows.filter((r) => r.some((x) => clean(x) !== ''));
}
export function parseImportFile({ fileName = '', dataBase64 = '' }) {
  const buf = Buffer.from(String(dataBase64 || ''), 'base64');
  if (!buf.length) throw new Error('file_required');
  if (buf.length > 30 * 1024 * 1024) throw new Error('file_too_large');
  const ext = fileName.toLowerCase().split('.').pop();
  return ext === 'xlsx' || ext === 'xlsm' ? parseXlsx(buf) : parseDelimited(buf.toString('utf8'));
}

const ALIASES = {
  worker: {
    name: ['nome', 'name', 'trabalhador', 'worker'],
    role: ['funcao', 'função', 'role', 'categoria', 'category'],
    workerType: ['vinculo', 'vínculo', 'worker type', 'tipo', 'type'],
    company: ['empresa', 'company'],
    nationality: ['nacionalidade', 'nationality'],
    birthDate: ['data nascimento', 'nascimento', 'birth date', 'birthdate'],
    phone: ['telefone', 'telemovel', 'telemóvel', 'phone', 'mobile'],
    email: ['email', 'e mail'],
    ccNumber: ['cc', 'numero cc', 'número cc', 'cartao cidadao', 'cartão cidadão'],
    ccExpiry: ['validade cc', 'cc validade', 'cc expiry'],
    passportNumber: ['passaporte', 'numero passaporte', 'número passaporte', 'passport'],
    passportExpiry: ['validade passaporte', 'passport expiry'],
    emergency: ['emergencia', 'emergência', 'contacto emergencia', 'emergency'],
    notes: ['notas', 'notes'],
  },
  supplier: {
    name: ['nome', 'name', 'fornecedor', 'supplier'],
    categories: ['categorias', 'categories', 'categoria', 'category'],
    contact: ['contacto', 'contact', 'pessoa contacto'],
    phone: ['telefone', 'phone', 'mobile'],
    email: ['email'],
    vat: ['nif', 'vat', 'tax id'],
    website: ['website', 'site'],
    address: ['morada', 'address'],
    rating: ['avaliacao', 'avaliação', 'rating'],
    preferred: ['preferencial', 'preferred'],
    notes: ['notas', 'notes'],
  },
  fair: {
    name: ['nome', 'name', 'feira', 'fair'],
    city: ['cidade', 'city'],
    country: ['pais', 'país', 'country'],
    venue: ['recinto', 'venue', 'local'],
    state: ['estado', 'state', 'status'],
    eventStart: ['inicio feira', 'início feira', 'event start', 'start'],
    eventEnd: ['fim feira', 'event end', 'end'],
    buildStart: ['inicio montagem', 'início montagem', 'build start'],
    buildEnd: ['fim montagem', 'build end'],
    dismantleStart: ['inicio desmontagem', 'início desmontagem', 'dismantle start'],
    dismantleEnd: ['fim desmontagem', 'dismantle end'],
    notes: ['notas', 'notes'],
  },
  project: {
    projectName: ['projeto', 'project', 'nome projeto', 'project name', 'stand'],
    client: ['cliente', 'client'],
    fairId: ['fair id', 'feira id'],
    fairName: ['feira', 'fair', 'nome feira'],
    hall: ['hall', 'pavilhao', 'pavilhão'],
    stand: ['stand numero', 'stand número', 'stand no', 'stand n'],
    notes: ['notas', 'notes'],
  },
  document: {
    workerId: ['worker id', 'trabalhador id'],
    workerName: ['trabalhador', 'worker', 'nome trabalhador'],
    type: ['tipo', 'type', 'documento', 'document'],
    expiry: ['validade', 'expiry', 'validity'],
    state: ['estado', 'state', 'status'],
    file: ['ficheiro', 'file', 'referencia', 'referência'],
    notes: ['notas', 'notes'],
  },
  travel: {
    fairId: ['fair id', 'feira id'],
    fairName: ['feira', 'fair', 'nome feira'],
    type: ['tipo', 'type', 'viagem'],
    date: ['data', 'date'],
    time: ['hora', 'time'],
    company: ['companhia', 'empresa', 'company'],
    ref: ['referencia', 'referência', 'reserva', 'ref'],
    from: ['origem', 'from', 'pickup'],
    to: ['destino', 'to', 'dropoff'],
    workerNames: ['trabalhadores', 'workers', 'passageiros', 'passengers'],
    status: ['estado', 'status'],
  },
  budget: {
    fairId: ['fair id', 'feira id'],
    fairName: ['feira', 'fair'],
    category: ['categoria', 'category'],
    amount: ['valor', 'amount', 'orcamento', 'orçamento'],
    projectName: ['projeto', 'project', 'stand'],
  },
  cost: {
    fairId: ['fair id', 'feira id'],
    fairName: ['feira', 'fair'],
    category: ['categoria', 'category'],
    amount: ['valor', 'amount', 'custo'],
    date: ['data', 'date'],
    supplierName: ['fornecedor', 'supplier'],
    vendor: ['entidade', 'vendor'],
    description: ['descricao', 'descrição', 'description'],
    costStage: ['estado', 'stage', 'status'],
  },
  accommodation: {
    fairId: ['fair id', 'feira id'],
    fairName: ['feira', 'fair'],
    hotel: ['hotel', 'alojamento'],
    checkin: ['check in', 'checkin', 'entrada'],
    checkout: ['check out', 'checkout', 'saida', 'saída'],
    workerNames: ['trabalhadores', 'workers', 'hospedes', 'hóspedes'],
    notes: ['notas', 'notes'],
  },
};
function autoMap(headers, entity) {
  const aliases = ALIASES[entity] || {},
    map = {};
  for (const [field, names] of Object.entries(aliases)) {
    const wanted = new Set(names.map(norm));
    const i = headers.findIndex((h) => wanted.has(norm(h)));
    if (i >= 0) map[field] = i;
  }
  return map;
}
function rowObject(row, map) {
  const o = {};
  for (const [field, i] of Object.entries(map)) o[field] = row[Number(i)] ?? '';
  return o;
}
function transform(entity, o, context = {}) {
  if (entity === 'worker')
    return {
      name: clean(o.name),
      role: clean(o.role),
      workerType: /extern/i.test(clean(o.workerType)) ? 'Externo' : 'Interno',
      company: clean(o.company) || context.defaultCompany || '',
      nationality: clean(o.nationality),
      birthDate: date(o.birthDate),
      phone: clean(o.phone),
      email: clean(o.email),
      ccNumber: clean(o.ccNumber),
      ccExpiry: date(o.ccExpiry),
      passportNumber: clean(o.passportNumber),
      passportExpiry: date(o.passportExpiry),
      emergency: clean(o.emergency),
      notes: clean(o.notes),
      archived: false,
    };
  if (entity === 'supplier')
    return {
      name: clean(o.name),
      categories: splitList(o.categories),
      contact: clean(o.contact),
      phone: clean(o.phone),
      email: clean(o.email),
      vat: clean(o.vat),
      website: clean(o.website),
      address: clean(o.address),
      rating: Math.max(1, Math.min(5, Math.round(num(o.rating) || 3))),
      preferred: bool(o.preferred),
      notes: clean(o.notes),
      archived: false,
    };
  if (entity === 'fair')
    return {
      name: clean(o.name),
      city: clean(o.city),
      country: clean(o.country),
      venue: clean(o.venue),
      state: clean(o.state) || 'Em Orçamentação',
      eventStart: date(o.eventStart),
      eventEnd: date(o.eventEnd),
      buildStart: date(o.buildStart),
      buildEnd: date(o.buildEnd),
      dismantleStart: date(o.dismantleStart),
      dismantleEnd: date(o.dismantleEnd),
      notes: clean(o.notes),
      isClosed: /conclu/i.test(clean(o.state)),
    };
  if (entity === 'project')
    return {
      projectName: clean(o.projectName),
      client: clean(o.client),
      fairId: clean(o.fairId),
      fairName: clean(o.fairName),
      hall: clean(o.hall),
      stand: clean(o.stand),
      notes: clean(o.notes),
    };
  if (entity === 'document')
    return {
      workerId: clean(o.workerId),
      workerName: clean(o.workerName),
      type: clean(o.type),
      expiry: date(o.expiry),
      state: clean(o.state) || 'Completo',
      file: clean(o.file),
      notes: clean(o.notes),
    };
  if (entity === 'travel')
    return {
      fairId: clean(o.fairId),
      fairName: clean(o.fairName),
      type: clean(o.type) || 'Voo Ida',
      date: date(o.date),
      time: clean(o.time),
      company: clean(o.company),
      ref: clean(o.ref),
      from: clean(o.from),
      to: clean(o.to),
      workerNames: splitList(o.workerNames),
      status: clean(o.status) || 'Por tratar',
    };
  if (entity === 'budget')
    return {
      fairId: clean(o.fairId),
      fairName: clean(o.fairName),
      category: clean(o.category),
      amount: num(o.amount),
      projectName: clean(o.projectName),
    };
  if (entity === 'cost')
    return {
      fairId: clean(o.fairId),
      fairName: clean(o.fairName),
      category: clean(o.category),
      amount: num(o.amount),
      date: date(o.date),
      supplierName: clean(o.supplierName),
      vendor: clean(o.vendor),
      description: clean(o.description),
      costStage: clean(o.costStage) || 'Gasto',
    };
  if (entity === 'accommodation')
    return {
      fairId: clean(o.fairId),
      fairName: clean(o.fairName),
      hotel: clean(o.hotel),
      checkin: date(o.checkin),
      checkout: date(o.checkout),
      workerNames: splitList(o.workerNames),
      notes: clean(o.notes),
      rooms: [],
    };
  return o;
}
function required(entity) {
  if (entity === 'project') return ['projectName'];
  if (entity === 'document') return ['type'];
  if (entity === 'travel') return ['fairId', 'type'];
  if (entity === 'budget' || entity === 'cost') return ['fairId', 'category'];
  if (entity === 'accommodation') return ['fairId', 'hotel'];
  return ['name'];
}
function validate(entity, x) {
  const errors = [...(x._referenceErrors || [])];
  delete x._referenceErrors;
  if (['budget', 'cost'].includes(entity) && !Number.isFinite(x.amount))
    errors.push('amount: valor inválido');
  for (const f of required(entity)) if (!clean(x[f])) errors.push(f + ' em falta');
  for (const f of [
    'birthDate',
    'ccExpiry',
    'passportExpiry',
    'eventStart',
    'eventEnd',
    'buildStart',
    'buildEnd',
    'dismantleStart',
    'dismantleEnd',
    'expiry',
    'date',
    'checkin',
    'checkout',
  ])
    if (x[f]) {
      const match = String(x[f]).match(
          /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})?)?$/,
        ),
        d = match ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : null;
      if (
        !match ||
        d.toISOString().slice(0, 10) !== String(x[f]).slice(0, 10) ||
        !Number.isFinite(Date.parse(x[f]))
      )
        errors.push(f + ': data inválida');
    }
  for (const [a, b] of [
    ['eventStart', 'eventEnd'],
    ['buildStart', 'buildEnd'],
    ['dismantleStart', 'dismantleEnd'],
    ['checkin', 'checkout'],
  ])
    if (x[a] && x[b] && Date.parse(x[b]) < Date.parse(x[a]))
      errors.push(a + '/' + b + ': intervalo inválido');
  for (const [field, type] of [
    ['fairId', 'fair'],
    ['workerId', 'worker'],
    ['supplierId', 'supplier'],
    ['projectId', 'project'],
  ])
    if (x[field] && !getRecord(type, String(x[field]))) errors.push(field + ': referência inexistente');
  return errors;
}
function resolveRefs(entity, x) {
  const referenceErrors = [],
    resolve = (type, name, predicate) => {
      const matches = listRecords(type, { archived: 'all' }).filter(predicate);
      if (matches.length !== 1)
        referenceErrors.push(
          name + ': ' + (matches.length ? 'referência ambígua' : 'referência inexistente'),
        );
      return matches.length === 1 ? matches[0] : null;
    };

  if (['project', 'travel', 'budget', 'cost', 'accommodation'].includes(entity) && !x.fairId && x.fairName) {
    const f = resolve('fair', 'Feira', (v) => norm(v.name) === norm(x.fairName));
    if (f) x.fairId = f.id;
  }
  if (entity === 'document' && !x.workerId && x.workerName) {
    const w = resolve('worker', 'Trabalhador', (v) => norm(v.name) === norm(x.workerName));
    if (w) x.workerId = w.id;
  }
  if (entity === 'budget' && x.projectName) {
    const p = resolve(
      'project',
      'Projeto',
      (v) => String(v.fairId) === String(x.fairId) && norm(v.projectName || v.name) === norm(x.projectName),
    );
    if (p) x.projectId = p.id;
  }
  if (entity === 'cost' && x.supplierName) {
    const sp = resolve('supplier', 'Fornecedor', (v) => norm(v.name) === norm(x.supplierName));
    if (sp) {
      x.supplierId = sp.id;
      if (!x.vendor) x.vendor = sp.name;
    }
  }
  if (['travel', 'accommodation'].includes(entity) && x.workerNames?.length) {
    const ids = [
      ...new Set(
        x.workerNames
          .map((nm) => resolve('worker', 'Trabalhador ' + nm, (v) => norm(v.name) === norm(nm))?.id)
          .filter(Boolean),
      ),
    ];
    x.workerIds = ids;
    if (entity === 'travel')
      x.passengerStatus = Object.fromEntries(
        ids.map((id) => [
          String(id),
          ['Confirmada', 'Emitida', 'Em espera', 'Por tratar'].includes(x.status) ? x.status : 'Por tratar',
        ]),
      );
  }
  if (referenceErrors.length) x._referenceErrors = referenceErrors;
  delete x.fairName;
  if (entity === 'document') delete x.workerName;
  if (['travel', 'accommodation'].includes(entity)) delete x.workerNames;
  if (entity === 'budget') delete x.projectName;
  if (entity === 'cost') delete x.supplierName;
  if (entity === 'travel') delete x.status;
  return x;
}
function duplicate(entity, x) {
  const list = listRecords(entity, { archived: 'all' });
  if (entity === 'worker')
    return list.find((v) => (x.email && norm(v.email) === norm(x.email)) || norm(v.name) === norm(x.name));
  if (entity === 'supplier')
    return list.find((v) => (x.vat && clean(v.vat) === clean(x.vat)) || norm(v.name) === norm(x.name));
  if (entity === 'fair')
    return list.find(
      (v) => norm(v.name) === norm(x.name) && String(v.eventStart || '') === String(x.eventStart || ''),
    );
  if (entity === 'project')
    return list.find(
      (v) =>
        String(v.fairId || '') === String(x.fairId || '') &&
        norm(v.projectName || v.name) === norm(x.projectName),
    );
  if (entity === 'document')
    return list.find(
      (v) =>
        String(v.workerId || '') === String(x.workerId || '') &&
        norm(v.type) === norm(x.type) &&
        String(v.expiry || '') === String(x.expiry || ''),
    );
  if (entity === 'travel')
    return list.find(
      (v) =>
        String(v.fairId || '') === String(x.fairId || '') &&
        norm(v.type) === norm(x.type) &&
        String(v.date || '') === String(x.date || '') &&
        norm(v.ref || '') === norm(x.ref || ''),
    );
  if (entity === 'budget')
    return list.find(
      (v) =>
        String(v.fairId || '') === String(x.fairId || '') &&
        norm(v.category) === norm(x.category) &&
        String(v.projectId || '') === String(x.projectId || ''),
    );
  if (entity === 'cost')
    return list.find(
      (v) =>
        String(v.fairId || '') === String(x.fairId || '') &&
        norm(v.category) === norm(x.category) &&
        String(v.date || '') === String(x.date || '') &&
        Number(v.amount || 0) === Number(x.amount || 0),
    );
  if (entity === 'accommodation')
    return list.find(
      (v) =>
        String(v.fairId || '') === String(x.fairId || '') &&
        norm(v.hotel) === norm(x.hotel) &&
        String(v.checkin || '') === String(x.checkin || ''),
    );
  return null;
}
export function previewBulkImport({ entity, fileName, dataBase64, mapping = {}, defaultCompany = '' }) {
  if (!ALIASES[entity]) throw new Error('unsupported_entity');
  const table = parseImportFile({ fileName, dataBase64 });
  if (table.length < 2) throw new Error('file_has_no_data');
  const headers = table[0].map(clean),
    map = Object.keys(mapping || {}).length ? mapping : autoMap(headers, entity),
    rows = [];
  for (let i = 1; i < table.length; i++) {
    const raw = transform(entity, rowObject(table[i], map), { defaultCompany }),
      resolved = resolveRefs(entity, { ...raw }),
      errors = validate(entity, resolved);
    rows.push({
      row: i + 1,
      data: resolved,
      errors,
      duplicate: !!(!errors.length && duplicate(entity, resolved)),
    });
  }
  return {
    ok: true,
    entity,
    headers,
    fields: Object.keys(ALIASES[entity] || {}),
    mapping: map,
    total: rows.length,
    valid: rows.filter((x) => !x.errors.length).length,
    duplicates: rows.filter((x) => x.duplicate).length,
    errors: rows.filter((x) => x.errors.length).length,
    rows: rows.slice(0, 50),
  };
}
export function importBulk(
  { entity, fileName, dataBase64, mapping = {}, mode = 'skip', defaultCompany = '' },
  userId,
) {
  const table = parseImportFile({ fileName, dataBase64 });
  if (table.length < 2) throw new Error('file_has_no_data');
  const headers = table[0].map(clean),
    map = Object.keys(mapping || {}).length ? mapping : autoMap(headers, entity),
    result = { imported: 0, updated: 0, skipped: 0, errors: [] };
  for (let i = 1; i < table.length; i++) {
    let x = resolveRefs(entity, transform(entity, rowObject(table[i], map), { defaultCompany }));
    const errors = validate(entity, x);
    if (errors.length) {
      result.errors.push({ row: i + 1, errors });
      continue;
    }
    const dup = duplicate(entity, x);
    if (dup && mode === 'skip') {
      result.skipped++;
      continue;
    }
    if (dup && mode === 'update') {
      x = { ...dup, ...x, id: dup.id };
      upsertRecord(entity, x, userId, 'bulk_update');
      result.updated++;
    } else {
      upsertRecord(entity, x, userId, 'bulk_import');
      result.imported++;
    }
  }
  return {
    ok: result.errors.length === 0 || result.imported + result.updated > 0,
    ...result,
    total: table.length - 1,
  };
}
export const BULK_ENTITY_FIELDS = ALIASES;
