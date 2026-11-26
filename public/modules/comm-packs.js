// Pacote por pessoa (Comunicação, v0.93 2C): que documentos de uma feira vão para cada pessoa.
// Puro: usado pelo servidor (rota /api/comm/packs) e pelo ecrã «Pacotes por pessoa».

export const DOC_KINDS = ['boarding', 'voucher', 'pass', 'info', 'plan', 'other'];
export const DOC_KIND_LABELS = {
  boarding: 'Cartão de embarque',
  voucher: 'Voucher hotel',
  pass: 'Passe de feira',
  info: 'Info da feira',
  plan: 'Planta do stand',
  other: 'Outros',
};
// Categorias dos carregamentos antigos (entity-upload-modal) → tipo. Faturas, contratos e propostas, e qualquer
// categoria desconhecida, são «Outros» (só vão para a pessoa marcada no anexo): nunca viram cartão/voucher.
const CATEGORY_KINDS = {
  'credencial / acesso': 'pass',
  planta: 'plan',
  'documento da feira': 'info',
  alojamento: 'voucher',
};
// Sem categoria, «Documento» ou «Reserva / Viagem» num voo/hotel: é o documento da reserva (tipo do registo).
const BOOKING_CATEGORIES = new Set(['', 'documento', 'reserva / viagem']);
const ENTITY_KINDS = { travel: 'boarding', accommodation: 'voucher' };
// Anexos da feira sem pessoa: só estes tipos vão para toda a equipa (nunca faturas, propostas, contratos).
const FAIR_WIDE_KINDS = new Set(['pass', 'plan', 'info']);

const str = (v) => String(v ?? '').trim();
export const recordPeople = (r = {}) => [...new Set(stayPeople(r))].filter(Boolean);
const toSet = (v) => (v instanceof Set ? v : Array.isArray(v) ? new Set(v.map(String)) : null);

export function docKindOf(att = {}) {
  const cat = str(att.category).toLowerCase();
  for (const k of DOC_KINDS) if (cat === k || cat === DOC_KIND_LABELS[k].toLowerCase()) return k;
  if (Object.hasOwn(CATEGORY_KINDS, cat)) return CATEGORY_KINDS[cat];
  if (BOOKING_CATEGORIES.has(cat)) {
    if (Object.hasOwn(ENTITY_KINDS, att.entity_type)) return ENTITY_KINDS[att.entity_type];
    return cat === 'reserva / viagem' ? 'boarding' : 'other';
  }
  return 'other';
}

const travelPeople = (t = {}) => [...(Array.isArray(t.workerIds) ? t.workerIds : []), t.workerId].map(str);
const stayPeople = (s = {}) => [
  ...travelPeople(s),
  ...(Array.isArray(s.rooms)
    ? s.rooms.flatMap((r) => (Array.isArray(r?.workerIds) ? r.workerIds : []))
    : []
  ).map(str),
];

function fmtDate(v) {
  const m = str(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : str(v);
}
const range = (a, z) => [fmtDate(a), fmtDate(z)].filter(Boolean).join(' a ');
const join = (xs, sep = ' · ') => xs.map(str).filter(Boolean).join(sep);
const LEADER = /chefe|respons[aá]vel|l[ií]der|gestor|coordenador/i;

function infoLines({ workerId, fair = {}, travels, stays, team, workers }) {
  const lines = [`Feira: ${str(fair.name) || '—'}`];
  const place = join([fair.venue, fair.city, fair.country]);
  if (place) lines.push(`Local: ${place}`);
  if (str(fair.address)) lines.push(`Morada: ${str(fair.address)}`);
  for (const [label, a, z] of [
    ['Antecipação', fair.anticipationStart, fair.anticipationEnd],
    ['Montagem', fair.buildStart, fair.buildEnd],
    ['Feira', fair.eventStart, fair.eventEnd],
    ['Desmontagem', fair.dismantleStart, fair.dismantleEnd],
  ])
    if (a || z) lines.push(`${label}: ${range(a, z)}`);
  const mine = travels
    .filter((t) => travelPeople(t).includes(workerId))
    .sort((a, b) => str(a.date + a.time).localeCompare(str(b.date + b.time)));
  if (mine.length) {
    lines.push('', 'Viagens');
    for (const t of mine) {
      const route = join([t.from || t.origin, t.to || t.destination], ' → ');
      lines.push(
        join([t.type, join([fmtDate(t.date), t.time], ' '), route, t.flightNumber, t.company, t.ref]),
      );
    }
  }
  const hotels = stays.filter((s) => stayPeople(s).includes(workerId));
  if (hotels.length) {
    lines.push('', 'Alojamento');
    for (const s of hotels)
      lines.push(
        join([
          s.hotel || s.name,
          s.address,
          range(s.checkin, s.checkout) && `${range(s.checkin, s.checkout)}`,
        ]),
      );
  }
  const wm = new Map(workers.map((w) => [str(w.id), w]));
  const lead = team.find((t) => LEADER.test(str(t.role) || str(wm.get(str(t.workerId))?.role)));
  const lw = lead && wm.get(str(lead.workerId));
  if (lw) lines.push('', `Responsável: ${join([lw.name, lw.phone, lw.email])}`);
  return lines;
}

export function packForPerson({
  workerId,
  fair = {},
  travels = [],
  stays = [],
  attachments = [],
  team = [],
  workers = [],
  include,
  exclude,
} = {}) {
  const wid = str(workerId);
  const inc = toSet(include) || new Set(DOC_KINDS);
  const exc = toSet(exclude) || new Set();
  const travelById = new Map(travels.map((t) => [str(t.id), t]));
  const stayById = new Map(stays.map((s) => [str(s.id), s]));
  const belongs = (a, kind) => {
    if (str(a.worker_id)) return str(a.worker_id) === wid;
    if (a.entity_type === 'worker') return str(a.entity_id) === wid;
    // «Outros» (faturas, contratos…) só vão para a pessoa marcada no anexo.
    if (kind === 'other') return false;
    if (a.entity_type === 'travel') return travelPeople(travelById.get(str(a.entity_id))).includes(wid);
    if (a.entity_type === 'accommodation') return stayPeople(stayById.get(str(a.entity_id))).includes(wid);
    // Só os da feira/projeto vão para todos; fichas de fornecedores e afins nunca.
    return (a.entity_type === 'fair' || a.entity_type === 'project') && FAIR_WIDE_KINDS.has(kind);
  };
  const items = [];
  for (const a of attachments) {
    if (!a || a.archived === true || Number(a.archived) === 1) continue;
    const kind = docKindOf(a);
    if (!inc.has(kind) || exc.has(str(a.id)) || !belongs(a, kind)) continue;
    items.push({
      attId: str(a.id),
      kind,
      label: DOC_KIND_LABELS[kind],
      fileName: str(a.file_name),
      _at: str(a.created_at),
    });
  }
  items.sort((x, y) => DOC_KINDS.indexOf(x.kind) - DOC_KINDS.indexOf(y.kind) || x._at.localeCompare(y._at));
  const missing = DOC_KINDS.filter((k) => k !== 'info' && inc.has(k) && !items.some((x) => x.kind === k));
  return {
    items: items.map(({ _at, ...x }) => x),
    missing,
    info: { lines: infoLines({ workerId: wid, fair: fair || {}, travels, stays, team, workers }) },
  };
}

// Lista para o Histórico: «Info da feira» (se incluída) e cada documento enviado.
export function packDocLabels(pack, include) {
  const inc = toSet(include) || new Set(DOC_KINDS);
  return [
    ...(inc.has('info') ? [DOC_KIND_LABELS.info] : []),
    ...pack.items.map((x) => `${x.label}: ${x.fileName}`),
  ];
}

// Telefone para o wa.me: só dígitos (sem «+» nem «00»); um número português de 9 dígitos ganha o 351.
export function waPhone(phone) {
  const d = String(phone ?? '')
    .replace(/\D/g, '')
    .replace(/^00/, '');
  return d.length === 9 ? `351${d}` : d;
}

// Vista de uma pessoa no ecrã «Pacotes por pessoa», a partir da pré-visualização do servidor (todos os tipos):
// found = vão no pacote; removed = tirados à mão; missing = tipos sem documento legível (com o motivo quando há
// um ficheiro em falta, ilegível ou saltado ao gerar o PDF). «Info da feira» é gerada; «Outros» só falta se
// houver um ficheiro que não se conseguiu ler.
export function packView(person = {}, { include, exclude, noInfo = false, skipped = [] } = {}) {
  const inc = toSet(include) || new Set(DOC_KINDS);
  const exc = toSet(exclude) || new Set();
  const skip = new Map((skipped || []).map((s) => [str(s.id), str(s.reason)]));
  const found = [],
    removed = [],
    bad = [];
  for (const it of person.items || []) {
    if (!inc.has(it.kind)) continue;
    if (exc.has(str(it.attId))) removed.push(it);
    else if (it.unreadable || skip.has(str(it.attId)))
      bad.push({ ...it, reason: str(it.unreadable) || skip.get(str(it.attId)) });
    else found.push(it);
  }
  const missing = [];
  for (const kind of DOC_KINDS) {
    if (kind === 'info' || !inc.has(kind) || found.some((x) => x.kind === kind)) continue;
    const why = bad.filter((x) => x.kind === kind);
    if (kind === 'other' && !why.length) continue;
    const m = { kind, label: DOC_KIND_LABELS[kind] };
    if (why.length) m.reason = why.map((x) => `${x.fileName}: ${x.reason}`).join('; ');
    missing.push(m);
  }
  return { found, removed, missing, info: inc.has('info') && !noInfo };
}
