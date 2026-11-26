// Campos «Tipo» e «Pessoa» ao carregar um anexo num voo, hotel ou feira (v0.93 2C): o tipo diz em que parte do
// pacote por pessoa entra (Comunicação › Pacotes por pessoa) e a pessoa diz a quem vai. O valor gravado em
// `category` é o rótulo do tipo (docKindOf entende-o); o resto («Outros») só vai para a pessoa escolhida.
import { DOC_KINDS, DOC_KIND_LABELS, recordPeople } from './comm-packs.js';

const PACK_ENTITIES = new Set(['travel', 'accommodation', 'fair']);
const OTHER_CATEGORIES = {
  travel: ['Fatura / Comprovativo', 'Proposta / Orçamento', 'Contrato', 'Outro'],
  accommodation: ['Fatura / Comprovativo', 'Proposta / Orçamento', 'Contrato', 'Outro'],
  fair: ['Documento', 'Proposta / Orçamento', 'Contrato', 'Fatura / Comprovativo', 'Outro'],
};
const DEFAULT_CATEGORY = {
  travel: DOC_KIND_LABELS.boarding,
  accommodation: DOC_KIND_LABELS.voucher,
  fair: 'Documento',
};
const ALL_LABEL = { travel: 'Todos neste voo', accommodation: 'Todos neste hotel', fair: 'Toda a equipa' };

export const asksDocKind = (entityType) => PACK_ENTITIES.has(entityType);

// Pessoas que se podem escolher: as do voo/hotel, ou a equipa da feira (por nome).
export function docKindPeople(entityType, { record = {}, team = [], workers = [] } = {}) {
  const wm = new Map(workers.map((w) => [String(w.id), w]));
  const ids =
    entityType === 'fair' ? [...new Set(team.map((t) => String(t.workerId || '')))] : recordPeople(record);
  return ids
    .filter(Boolean)
    .map((id) => ({ id, name: String(wm.get(id)?.name || 'Trabalhador') }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
}

export function docKindFieldsHtml(esc, { entityType, people = [], kindId, workerId, value = '' }) {
  const def = value || DEFAULT_CATEGORY[entityType] || 'Documento';
  const opt = (v) => `<option value="${esc(v)}"${v === def ? ' selected' : ''}>${esc(v)}</option>`;
  const kinds = DOC_KINDS.filter((k) => k !== 'other').map((k) => opt(DOC_KIND_LABELS[k]));
  const others = (OTHER_CATEGORIES[entityType] || ['Outro']).map(opt);
  return (
    `<label class="full"><span>Tipo</span><select id="${kindId}">` +
    `<optgroup label="Documentos da equipa">${kinds.join('')}</optgroup>` +
    `<optgroup label="Outros (só para a pessoa escolhida)">${others.join('')}</optgroup></select></label>` +
    `<label class="full"><span>Pessoa</span><select id="${workerId}">` +
    `<option value="">${esc(ALL_LABEL[entityType] || 'Todos')}</option>` +
    people.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('') +
    `</select><small class="doc-kind-note">Vai no pacote de cada pessoa (Comunicação › Pacotes por pessoa). ` +
    `Faturas, contratos e outros só vão para a pessoa escolhida.</small></label>`
  );
}
