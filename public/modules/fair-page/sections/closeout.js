// Ficha da Feira: Encerramento Pós-Feira (só existe com registo de encerramento). Puro: recebe `v`, devolve HTML.
import { phaseAttr } from '../phases.js';

const P_STYLE = 'margin:4px 0;font-size:12px;color:#334155';

function noteHtml(label, text, esc) {
  if (!text) return '';
  return `<div class="mini-row"><b>${label}</b><p style="${P_STYLE}">${esc(text).replace(/\n/g, '<br>')}</p></div>`;
}

function ratingsHtml(ratings, esc) {
  if (!(ratings || []).length) return '';
  const stars = (x) => '⭐'.repeat(Math.min(5, Math.max(1, x.score || 3)));
  return (
    `<div class="mini-row"><b>Avaliações:</b> ` +
    `${ratings.map((x) => `<span style="margin-right:8px">${esc(x.name)} ${stars(x)}</span>`).join('')}</div>`
  );
}

export function closeoutSectionHtml({ closeout, esc, fmtDate }) {
  if (!closeout) return '';
  const when = fmtDate(closeout.closedAt?.slice?.(0, 10) || closeout.createdAt?.slice?.(0, 10));
  return (
    `<section class="card fair-secondary" id="fairSecCloseout" ${phaseAttr('fairSecCloseout')}><div class="card-head">` +
    `<div><h4>📋 Encerramento Pós-Feira</h4><small>Registado em ${when}</small></div>` +
    `<button class="btn" id="fairCloseoutEdit">Editar</button></div>` +
    noteHtml('Lições aprendidas:', closeout.lessonsLearned, esc) +
    noteHtml('Retorno material:', closeout.materialReturn, esc) +
    ratingsHtml(closeout.supplierRatings, esc) +
    `</section>`
  );
}
