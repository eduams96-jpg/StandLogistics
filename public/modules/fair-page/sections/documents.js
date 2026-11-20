// Ficha da Feira: Central de Documentos. Puro: recebe `v`, devolve HTML.
import { phaseAttr } from '../phases.js';

function fileRow(x, esc) {
  return (
    `<div class="mini-row action-row"><b>${esc(x.file_name)}</b>` +
    `<span>${esc(x.category || 'Documento')} · ${(x.size / 1024).toFixed(1)} KB</span><div class="row-actions">` +
    `<button class="icon-btn" data-fair-file="${esc(x.id)}" title="Download">↓</button>` +
    `<button class="icon-btn danger" data-fair-file-del="${esc(x.id)}" title="Arquivar">×</button></div></div>`
  );
}

export function documentsSectionHtml({ d, esc, canEdit }) {
  const add = canEdit === false ? '' : '<button class="btn" id="fairAddFile">+ Ficheiro</button>';
  const rows =
    d.files
      .slice(0, 8)
      .map((x) => fileRow(x, esc))
      .join('') ||
    '<div class="empty helpful">Sem ficheiros. Arrasta propostas, plantas, credenciais ou documentos para a caixa acima.</div>';
  return (
    `<section class="card ${d.files.length ? '' : 'fair-empty-section'}" id="fairSecDocs" ${phaseAttr('fairSecDocs')}>` +
    `<div class="card-head"><h4>Central de Documentos</h4>${add}</div>` +
    `<div id="fairDropzone" class="dropzone"><b>Arrasta ficheiros para aqui</b>` +
    `<span>ou clica para escolher · máximo 25 MB por ficheiro</span></div>${rows}</section>`
  );
}
