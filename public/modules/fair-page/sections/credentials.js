// Ficha da Feira: cartão inline "🪪 Credenciação & Passes" no separador Preparar. Puro, sem DOM.
import { phaseAttr } from '../phases.js';
import { BADGE_STATUSES } from '../../people/badges.js';
import { buildCredentialsModel } from '../../fair-credentials-travel.js';

export const credStateCls = (v) =>
  v === 'Emitido / Entregue'
    ? 'ok'
    : v === 'Submetido no Portal'
      ? 'sent'
      : v === 'Pedido'
        ? 'requested'
        : v === 'Não aplicável'
          ? 'na'
          : 'todo';

function shortCredFile(name = '') {
  const s = String(name || 'Passe');
  return s.length > 20 ? `${s.slice(0, 17)}…` : s;
}

function credAttachmentsHtml(entityType, entityId, workerId, label, files = [], { esc, canEdit } = {}) {
  const same = (a, b) => String(a) === String(b);
  const list = (files || []).filter((f) => {
    if (entityType === 'worker') {
      return same(f.worker_id, workerId) || (f.entity_type === 'worker' && same(f.entity_id, entityId));
    }
    return f.entity_type === entityType && same(f.entity_id, entityId);
  });
  const chips = list
    .map(
      (f) =>
        `<span class="adj-file-chip">` +
        `<button type="button" class="link-btn adj-file-open" data-fair-file="${esc(f.id)}" ` +
        `title="Abrir / pré-visualizar ${esc(f.file_name)}">🪪 ${esc(shortCredFile(f.file_name))}</button>` +
        (canEdit
          ? `<button type="button" class="adj-file-del" data-fair-file-del="${esc(f.id)}" ` +
            `aria-label="Arquivar anexo ${esc(f.file_name)}" title="Arquivar">×</button>`
          : '') +
        `</span>`,
    )
    .join('');
  const add = canEdit
    ? `<button type="button" class="btn compact adj-attach-btn" ` +
      `data-cred-attach="${esc(entityType)}|${esc(entityId)}|${esc(workerId || '')}" ` +
      `data-cred-attach-label="${esc(label)}" ` +
      `title="Anexar passe (sincroniza com Documentos e WhatsApp)">📎 Anexar</button>`
    : list.length
      ? ''
      : '<span class="muted">—</span>';
  return `<div class="adj-files">${chips}${add}</div>`;
}

export function credentialsSectionHtml({ d, esc, fmtDate, canEdit }) {
  const model = buildCredentialsModel({
    fair: d.fair || {},
    team: d.fair_team || [],
    workers: d.workers || [],
    trucks: d.truck || [],
    transportDocs: d.fair_transport_doc || [],
  });
  const files = d.files || [];
  const editable = canEdit !== false;
  const dis = editable ? '' : ' disabled';

  const sel = (cls, label, value) =>
    `<select class="${cls} cred-state" data-state="${credStateCls(value)}" aria-label="${esc(label)}"${dis}>` +
    BADGE_STATUSES.map(
      (s) => `<option value="${esc(s)}"${s === value ? ' selected' : ''}>${esc(s)}</option>`,
    ).join('') +
    `</select>`;

  const allSel = (id, label) =>
    editable
      ? `<select class="cred-all" id="${id}" aria-label="${esc(label)}"><option value="">Aplicar a todos…</option>` +
        BADGE_STATUSES.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('') +
        `</select>`
      : '';

  const chip = (label, done, total) =>
    `<span class="cred-chip${total && done === total ? ' ok' : ''}"><b>${done}/${total}</b> ${label}</span>`;

  const teamRowsHtml = model.teamRows.length
    ? model.teamRows
        .map(
          (r) =>
            `<tr data-cred-card-team="${esc(r.teamRecordId)}">` +
            `<td><b>${esc(r.name)}</b><small>${esc([r.role, r.company].filter(Boolean).join(' · '))}</small></td>` +
            `<td class="${r.docNumber === 'Sem doc.' ? 'muted' : ''}">${
              r.docNumber === 'Sem doc.' ? '—' : esc(r.docNumber)
            }</td>` +
            `<td><div class="cred-pair">${sel('cred-team-status', `Montagem (${r.name})`, r.badgeStatus)}` +
            `<input type="text" class="cred-team-ref" value="${esc(r.badgeRef)}" ` +
            `placeholder="N.º passe" aria-label="N.º passe montagem (${esc(r.name)})"${dis}></div></td>` +
            `<td><div class="cred-pair">${sel('cred-exh-status', `Expositor (${r.name})`, r.exhibitorBadgeStatus)}` +
            `<input type="text" class="cred-exh-ref" value="${esc(r.exhibitorBadgeRef)}" ` +
            `placeholder="N.º passe" aria-label="N.º passe expositor (${esc(r.name)})"${dis}></div></td>` +
            `<td>${credAttachmentsHtml('worker', r.workerId, r.workerId, `Passes · ${r.name}`, files, {
              esc,
              canEdit: editable,
            })}</td></tr>`,
        )
        .join('')
    : '<tr><td colspan="5" class="empty">Sem equipa atribuída a esta feira.</td></tr>';

  const truckRowsHtml = model.truckRows.length
    ? model.truckRows
        .map(
          (tr) =>
            `<tr data-cred-card-truck="${esc(tr.truckId)}">` +
            `<td><b>${esc(tr.company)}</b><small>${esc(tr.plate)}</small></td>` +
            `<td>${esc(tr.driver)}<small>${tr.date ? esc(fmtDate(tr.date)) : '—'}</small></td>` +
            `<td>${sel('cred-truck-status', `Passe viatura (${tr.company})`, tr.passStatus)}</td>` +
            `<td><input type="text" class="cred-truck-slot" value="${esc(tr.passSlot)}" ` +
            `placeholder="Porta 4 · 08h-10h" aria-label="Portão / Slot (${esc(tr.company)})"${dis}></td>` +
            `<td><input type="text" class="cred-truck-ref" value="${esc(tr.passRef)}" ` +
            `placeholder="SLOT-441" aria-label="Ref. passe (${esc(tr.company)})"${dis}></td>` +
            `<td>${credAttachmentsHtml(
              'truck',
              tr.truckId,
              '',
              `Passe Viatura · ${tr.plate || tr.company}`,
              files,
              {
                esc,
                canEdit: editable,
              },
            )}</td></tr>`,
        )
        .join('')
    : '<tr><td colspan="6" class="empty">Sem viaturas registadas nesta feira.</td></tr>';

  const actions = editable
    ? `<button type="button" class="btn" id="fairCredMatrixBtn" title="Abrir Matriz de Credenciação em janela">⤢ Janela</button>` +
      `<button type="button" class="btn primary" id="fairCredSaveBtn">Guardar Credenciação</button>`
    : `<button type="button" class="btn" id="fairCredMatrixBtn" title="Ver Matriz de Credenciação">🪪 Ver matriz</button>`;

  const summary =
    `${model.completionPct}% pronto · ${model.teamIssued}/${model.teamTotal} montagem · ` +
    `${model.exhibitorIssued}/${model.exhibitorTotal} expositor · ${model.trucksIssued}/${model.trucksTotal} viaturas`;

  return (
    `<section class="card fair-span2" id="fairSecCredentials" ${phaseAttr('fairSecCredentials')}>` +
    `<div class="card-head"><div><h4>🪪 Credenciação &amp; Passes</h4><small>${summary}</small></div>` +
    `<div class="actions">${actions}</div></div>` +
    `<div class="cred-progress">` +
    `<progress class="cred-prog" value="${model.completionPct}" max="100" aria-label="Progresso de credenciação"></progress>` +
    `<b>${model.completionPct}%</b>` +
    `${chip('Montagem', model.teamIssued, model.teamTotal)}` +
    `${chip('Expositor', model.exhibitorIssued, model.exhibitorTotal)}` +
    `${chip('Viaturas', model.trucksIssued, model.trucksTotal)}` +
    `</div>` +
    `<h5 class="cred-h">Equipa <small>${model.teamTotal} ${model.teamTotal === 1 ? 'pessoa' : 'pessoas'}</small></h5>` +
    `<div class="cred-table-wrap"><table class="cred-grid"><thead><tr>` +
    `<th>Nome</th><th>Documento</th>` +
    `<th><div class="cred-th">Montagem / Desmontagem ${allSel('credCardAllTeam', 'Aplicar montagem a todos')}</div></th>` +
    `<th><div class="cred-th">Passe Expositor ${allSel('credCardAllExh', 'Aplicar expositor a todos')}</div></th>` +
    `<th>Passes / Docs</th>` +
    `</tr></thead><tbody>${teamRowsHtml}</tbody></table></div>` +
    `<div class="cred-h-row"><h5 class="cred-h">Viaturas <small>camiões de Transportes · usa "+ Registar Viatura" para adicionar aqui</small></h5>` +
    (editable
      ? '<button type="button" class="btn compact" id="fairCredAddTruckBtn">+ Registar Viatura</button>'
      : '') +
    `</div>` +
    `<div class="cred-table-wrap"><table class="cred-grid"><thead><tr>` +
    `<th>Viatura</th><th>Motorista · Data</th>` +
    `<th><div class="cred-th">Estado do passe ${allSel('credCardAllTruck', 'Aplicar passe a todas as viaturas')}</div></th>` +
    `<th>Portão / Slot</th><th>Ref. passe</th><th>Passe Viatura</th>` +
    `</tr></thead><tbody>${truckRowsHtml}</tbody></table></div>` +
    `<input type="file" id="fairCredFileInput" class="hidden" multiple>` +
    `</section>`
  );
}
