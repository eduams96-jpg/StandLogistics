// Ficha da Feira: Central de Documentos (sincronizada com ✓ Adjudicações). Puro: recebe `v`, devolve HTML.
import { phaseAttr } from '../phases.js';

function linkedLabel(x, d) {
  const same = (a, b) => String(a) === String(b);
  const et = x.entity_type || 'fair';
  const eid = x.entity_id;
  if (et === 'freight_quote') {
    const q = (d.fair_transport_doc || []).find((a) => same(a.id, eid));
    return `🚚 Transporte · ${q?.carrier || 'Cotação'}`;
  }
  if (et === 'truck') {
    const t = (d.truck || []).find((a) => same(a.id, eid));
    return `🚚 Camião · ${t?.company || t?.plate || 'Transporte'}`;
  }
  if (et === 'travel') {
    const t = (d.travel || []).find((a) => same(a.id, eid));
    return `✈️ Voo · ${[t?.type, t?.flightNumber || t?.company].filter(Boolean).join(' ') || 'Viagem'}`;
  }
  if (et === 'accommodation') {
    const s = (d.accommodation || []).find((a) => same(a.id, eid));
    return `🏨 Hotel · ${s?.hotel || 'Alojamento'}`;
  }
  if (et === 'support_van') {
    const c = (d.fair_transport_doc || []).find((a) => same(a.id, eid));
    return `🚗 Rent-a-car · ${c?.rentalCompany || 'Viatura'}`;
  }
  if (et === 'cost') {
    const c = (d.cost || []).find((a) => same(a.id, eid));
    return `💶 Custo · ${c?.category || c?.description || 'Despesa'}`;
  }
  if (et === 'project') {
    const p = (d.project || []).find((a) => same(a.id, eid));
    return `📐 Stand · ${p?.projectName || p?.name || 'Projeto'}`;
  }
  if (et === 'worker') {
    const w = (d.workers || []).find((a) => same(a.id, eid || x.worker_id));
    return `👷 Trabalhador · ${w?.name || 'Equipa'}`;
  }
  return '📁 Feira';
}

function fileRow(x, d, esc, editable) {
  const origin = linkedLabel(x, d);
  const del = editable
    ? `<button class="icon-btn danger" data-fair-file-del="${esc(x.id)}" aria-label="Arquivar documento ${esc(
        x.file_name,
      )}" title="Arquivar">×</button>`
    : '';
  return (
    `<div class="mini-row action-row"><b>${esc(x.file_name)}</b>` +
    `<span><span class="tag doc-link-tag">${esc(origin)}</span> · ${esc(x.category || 'Documento')} · ${(
      x.size / 1024
    ).toFixed(1)} KB</span><div class="row-actions">` +
    `<button class="icon-btn" data-fair-file="${esc(x.id)}" aria-label="Abrir documento ${esc(
      x.file_name,
    )}" title="Abrir / pré-visualizar">👁</button>${del}</div></div>`
  );
}

export function documentsSectionHtml({ d, esc, canEdit }) {
  const editable = canEdit !== false;
  const add = editable ? '<button class="btn" id="fairAddFile">+ Ficheiro</button>' : '';
  const rows =
    d.files.length > 0
      ? `<div class="docs-list">${d.files.map((x) => fileRow(x, d, esc, editable)).join('')}</div>`
      : '<div class="empty helpful">Sem ficheiros. Arrasta para aqui ou anexa diretamente em ✓ Adjudicações.</div>';
  return (
    `<section class="card ${d.files.length ? '' : 'fair-empty-section'}" id="fairSecDocs" ${phaseAttr('fairSecDocs')}>` +
    `<div class="card-head"><div><h4>📎 Central de Documentos <span class="docs-count">${
      d.files.length
    }</span></h4><small>Sincronizada com ✓ Adjudicações · bilhetes, vouchers, faturas e plantas</small>` +
    `</div><div class="actions">${add}</div></div>` +
    `<div id="fairDropzone" class="dropzone"><b>Arrasta ficheiros para aqui</b>` +
    `<span>ou clica para escolher · máximo 25 MB por ficheiro</span></div>${rows}</section>`
  );
}
