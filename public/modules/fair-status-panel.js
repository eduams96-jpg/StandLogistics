// Painel "O que falta" no topo da ficha da Feira, ligado ao modelo único (fair-status/).
// Substitui a caixa da Preparação, a lista "Ainda por configurar" e o Mapa de Controlo.
import { AREAS, AREA_LABELS } from './fair-status/index.js';
import { localDay } from './fair-status/text.js';
import { openQuickAdd, bindQuickAdd } from './control-map.js';
import { revealFairElement, jumpClick } from './fair-page/shell.js';

const ICON = { ok: '🟢', warn: '🟡', bad: '🔴' };
const FASE = {
  orcamentar: 'Orçamentar',
  preparar: 'Preparar',
  montar: 'Montar',
  feira: 'Feira',
  fechar: 'Fechar',
};

const ACTION_LABELS = {
  fairEdit: 'Datas',
  fairAddProject: '+ Stand',
  fairStaffingEdit: 'Definir',
  fairTeamBulk: 'Equipa',
  fairAddTravel: '+ Viagem',
  fairTripAdjMap: 'Adjudicar',
  fairAddStay: '+ Hotel',
  fairCredMatrixBtn: 'Passes',
  fairOpenCapaSection: 'Capa',
  fairAddFile: '+ Doc',
  fairFinanceDetail: 'Custos',
  fairSubTimesheetBtn: 'Horas',
  fairCloseoutBtn: 'Pós-feira',
  fairTransportPanelBtn: 'Transportes',
};

function directActionLabel(p) {
  const act = p?.abrir?.acao || '';
  return ACTION_LABELS[act] || (p?.abrir?.passo === 'cotacoes' ? 'Cotações' : 'Abrir →');
}

function itemHtml(p, i, { esc, fmtDate, today }) {
  const late = p.prazo && p.prazo < today;
  const when = p.prazo
    ? `<small class="fs-when${late ? ' late' : ''}">${fmtDate(p.prazo)}${late ? ' · atrasado' : ''}</small>`
    : '';
  const actText = directActionLabel(p);
  return (
    `<li class="fs-item ${p.gravidade}"><div class="fs-item-main">` +
    `<div class="fs-item-meta"><span class="fs-area">${esc(AREA_LABELS[p.area])}</span> ${when}</div>` +
    ` <span class="fs-text">${esc(p.texto)}</span></div>` +
    `<button type="button" class="btn compact fs-go" data-status-go="${i}" title="Abrir ${esc(
      actText,
    )}">${esc(actText)}</button></li>`
  );
}

function criteriaHtml(prep, esc) {
  const rows = prep.criterios
    .map((c) => {
      const v = !c.aplicavel
        ? 'Não aplicável'
        : c.completo === 1
          ? 'Concluído'
          : c.completo === 0
            ? 'Por preparar'
            : `${Math.round(c.completo * 100)}%`;
      return `<div><span>${esc(c.label)}</span><b>${v}</b></div>`;
    })
    .join('');
  return (
    `<details class="preparation-explanation" id="fairPreparationExplanation">` +
    `<summary>Como é calculada a preparação · ${prep.pct}%</summary>` +
    '<p>Os critérios não aplicáveis não reduzem a percentagem. As datas da Feira valem 10% no total; ' +
    'a Equipa só conta por inteiro quando as necessidades por função estão definidas (sem plano conta metade).</p>' +
    `<div class="detail-list">${rows}</div></details>`
  );
}

const PHASES_ORDER = ['orcamentar', 'preparar', 'montar', 'feira', 'fechar'];
const SEV_RANK = { critico: 0, atencao: 1, info: 2 };

function groupedPendenciasHtml(pendencias, opts) {
  const tagged = pendencias.map((p, i) => [p, i]);
  return PHASES_ORDER.map((phaseKey) => {
    const items = tagged
      .filter(([p]) => (p.fase || 'preparar') === phaseKey)
      .sort((a, b) => (SEV_RANK[a[0].gravidade] ?? 9) - (SEV_RANK[b[0].gravidade] ?? 9));
    if (!items.length) return '';
    return (
      `<div class="fs-group">` +
      `<div class="fs-group-head phase-${phaseKey}"><span class="fs-dot"></span><b>${
        FASE[phaseKey] || phaseKey
      }</b><span class="fs-group-count">${items.length}</span></div>` +
      `<ul class="fs-list">${items.map(([p, i]) => itemHtml(p, i, opts)).join('')}</ul></div>`
    );
  }).join('');
}

export function statusPanelHtml(status, { esc = String, fmtDate = (v) => v, today = localDay() } = {}) {
  const { semaforo: s, preparacao: prep, pendencias } = status;
  const opts = { esc, fmtDate, today };
  const top = groupedPendenciasHtml(pendencias, opts);
  const byArea = AREAS.map((a) => {
    const own = pendencias.map((p, i) => [p, i]).filter(([p]) => p.area === a);
    return own.length
      ? `<h5>${esc(AREA_LABELS[a])}</h5><ul class="fs-list">${own.map(([p, i]) => itemHtml(p, i, opts)).join('')}</ul>`
      : '';
  }).join('');
  const grid = AREAS.map((a) => {
    const st = status.areas[a];
    const n = st.pendencias;
    return `<div class="cm-sq ${st.estado}" data-status-area="${a}"><span>${esc(AREA_LABELS[a])}</span><b>${n ? `${n} por tratar` : 'Em dia'}</b></div>`;
  }).join('');
  const prazos = status.prazos.length
    ? `<ul>${status.prazos.map((x) => `<li class="${x.atrasado ? 'late' : ''}"><span>${fmtDate(x.data)}${x.atrasado ? ' · atrasado' : ''}</span>${esc(x.texto)}</li>`).join('')}</ul>`
    : '<p class="muted">Sem prazos nos próximos 14 dias.</p>';
  return `<section class="card fair-span2 fair-status-panel" id="fairStatusPanel">
  <div class="card-head fs-head" data-status-head>
    <div class="fs-title-row">
      <div><h4>O que falta</h4><small>Fase atual: <b>${FASE[status.fase]}</b></small></div>
      <span class="fs-total-badge">${pendencias.length}</span>
    </div>
    <div class="fs-overview-strip">
      <span class="cm-health ${s.estado}">${ICON[s.estado]} ${s.label} · ${s.ok}/${s.total} áreas em dia</span>
      <div class="fs-prep-box">
        <span class="fs-prep">Preparação ${prep.pct}%</span>
        <progress class="fs-progress" value="${prep.pct}" max="100"></progress>
      </div>
    </div>
    <div class="actions fs-actions-row">
      <button type="button" class="btn" id="cmQuickBtn" title="Também com a tecla +">＋ Criar <kbd>+</kbd></button>
      <button type="button" class="btn" id="cmCopySummary" title="Resumo para a direção (e-mail / WhatsApp)">📋 Copiar resumo</button>
    </div>
  </div>
  ${pendencias.length ? `<div class="fs-top fs-groups">${top}</div>` : '<p class="fs-empty">Tudo em dia nesta fase.</p>'}
  <details class="fs-all"><summary data-status-all>Mapa das 10 áreas e prazos (${pendencias.length})</summary>
    <div class="control-map cm-grid">${grid}</div>${byArea}
    <div class="cm-next"><b>Próximos 14 dias</b>${prazos}</div>${criteriaHtml(prep, esc)}
  </details>
</section>`;
}

export function statusSummaryText(status, fair = {}, fmtDate = (v) => v) {
  const s = status.semaforo;
  const lines = [
    `${fair.name || 'Feira'} — Estado geral: ${ICON[s.estado]} ${s.label} (${s.ok}/${s.total} áreas em dia) · Preparação ${status.preparacao.pct}%`,
  ];
  const open = status.pendencias.filter((p) => p.gravidade !== 'info');
  if (open.length) lines.push('', 'Falta:', ...open.map((p) => `• ${AREA_LABELS[p.area]}: ${p.texto}`));
  if (status.prazos.length)
    lines.push(
      '',
      'Próximos 14 dias:',
      ...status.prazos.map((x) => `• ${fmtDate(x.data)}${x.atrasado ? ' (atrasado)' : ''} — ${x.texto}`),
    );
  return lines.join('\n');
}

// Abre o sítio de uma pendência: muda para o separador onde está (de preferência o da `fase` da pendência),
// mostra e faz scroll à secção; se houver ação, abre-a (mesmo no menu "Mais ▾").
export function openPendencia(abrir = {}, { toast = () => {}, fase } = {}) {
  const sec = abrir.seccao && document.getElementById(abrir.seccao);
  // Só uma secção pedida e inexistente muda de separador aqui; pendências só de ação usam o botão (mais abaixo).
  if (abrir.seccao) revealFairElement(sec || null, fase);
  if (sec) {
    sec.classList.remove('fair-empty-section', 'fair-secondary', 'sec-collapsed');
    sec.closest('.sec-collapsed')?.classList.remove('sec-collapsed');
    sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (!abrir.acao) return;
  const btn = document.getElementById(abrir.acao);
  if (!btn) return toast('Esta ação não está disponível nesta feira.');
  const menu = btn.closest('details');
  if (menu && !menu.open) menu.open = true;
  revealFairElement(btn, fase);
  jumpClick(btn, { passo: abrir.passo });
}

export function bindStatusPanel(root, { status, fair = {}, fmtDate = (v) => v, toast = () => {} } = {}) {
  const panel = root?.querySelector('#fairStatusPanel');
  if (!panel) return;
  panel.addEventListener('click', (e) => {
    const go = e.target.closest('[data-status-go]');
    if (go) {
      const p = status.pendencias[Number(go.dataset.statusGo)];
      return openPendencia(p?.abrir, { toast, fase: p?.fase });
    }
    const sq = e.target.closest('[data-status-area]');
    if (sq) {
      const first = status.pendencias.find((p) => p.area === sq.dataset.statusArea);
      if (first) openPendencia({ seccao: first.abrir.seccao }, { toast, fase: first.fase });
    }
  });
  panel.querySelector('#cmCopySummary')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(statusSummaryText(status, fair, fmtDate));
      toast('Resumo copiado — cola no e-mail ou WhatsApp');
    } catch {
      toast('Não foi possível copiar');
    }
  });
  bindQuickAdd();
  panel.querySelector('#cmQuickBtn')?.addEventListener('click', openQuickAdd);
  // Primeira abertura da feira nesta sessão: se houver algo crítico, vai direto à secção, mas só se ela estiver
  // à vista no separador inicial (nunca muda de separador).
  try {
    const key = `slFairOpened:${fair.id || ''}`;
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1');
      const bad = status.pendencias.find((p) => p.gravidade === 'critico' && p.abrir.seccao);
      const target = bad && document.getElementById(bad.abrir.seccao);
      const visible = () => target?.isConnected && target.getClientRects().length > 0;
      if (target)
        setTimeout(() => visible() && target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
    }
  } catch {}
}

// Campos que o Dossier da feira (fair-quality-impact.js) lê: preparação, critérios e situação.
export function dossierStatus(status) {
  const p = status.preparacao;
  return {
    score: p.pct,
    issues: status.pendencias.filter((x) => x.gravidade !== 'info').map((x) => x.texto),
    preparation: {
      criteria: p.criterios.map((c) => ({
        key: c.key,
        label: c.label,
        applicable: c.aplicavel,
        completion: c.completo,
      })),
    },
  };
}
