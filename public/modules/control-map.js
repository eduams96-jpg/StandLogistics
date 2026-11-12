// Mapa de Controlo da Feira: quadrados com o que falta, botão "Resolver" que abre a janela certa,
// próximos 14 dias e semáforo geral com resumo para enviar à direção.

// Botão da ficha que resolve cada área (se existir na página); senão salta para a secção.
const FIX = {
  Equipa: ['#fairStaffingEdit', 'Definir necessidades'],
  Transportes: ['#fairFreightQuotesBtn', 'Cotações'],
  Credenciais: ['#fairCredMatrixBtn', 'Abrir matriz'],
  Viagens: ['#fairTripAdjMap', 'Mapa de adjudicação'],
  Alojamento: ['#fairSecStay', 'Ver quartos'],
  'Capa & Tarefas': ['#fairOpenCapaSection', 'Abrir capa'],
  Orçamento: ['#fairSecFinance', 'Ver apuramento'],
  Documentação: ['#fairAddFile', 'Adicionar ficheiro'],
  Presenças: ['#fairSubTimesheetBtn', 'Mapa de horas'],
  Encerramento: ['#fairCloseoutEdit', 'Preencher']
};
const JUMP = { Equipa: 'fairSecTeam', Transportes: 'fairSecTransport', Credenciais: 'fairSecTeam', Viagens: 'fairSecTravel', Alojamento: 'fairSecStay', 'Capa & Tarefas': 'fairSecTasks', Orçamento: 'fairSecFinance', Documentação: 'fairSecDocs', Presenças: 'fairSecAttendance' };
const RANK = { bad: 2, warn: 1, ok: 0 };
const ICON = { bad: '🔴', warn: '🟡', ok: '🟢' };

export function overallHealth(items = []) {
  const worst = items.reduce((m, [, c]) => Math.max(m, RANK[c] ?? 0), 0);
  const state = worst === 2 ? 'bad' : worst === 1 ? 'warn' : 'ok';
  return { state, label: state === 'bad' ? 'Crítico' : state === 'warn' ? 'Atenção' : 'Em dia', ok: items.filter(([, c]) => c === 'ok').length, total: items.length };
}

const day = v => String(v || '').slice(0, 10);
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

// Prazos dos próximos `days` dias (e os já atrasados) a partir dos dados da ficha.
export function upcomingDeadlines(d = {}, { today = new Date().toISOString().slice(0, 10), days = 14, names = new Map() } = {}) {
  const until = addDays(today, days), out = [];
  const push = (date, text, target, kind) => { const dt = day(date); if (dt && dt <= until) out.push({ date: dt, text, target, kind, late: dt < today }); };
  const f = d.fair || {};
  [['Antecipação', f.anticipationStart], ['Montagem', f.buildStart], ['Feira', f.eventStart], ['Desmontagem', f.dismantleStart]].forEach(([n, v]) => { if (day(v) >= today) push(v, `Início ${n}`, '', 'phase'); });
  for (const t of [...(d.task || []), ...(d.requirement || [])]) if (t.due && !['Concluído', 'Não aplicável'].includes(t.state)) push(t.due, t.title || 'Tarefa', 'fairSecTasks', 'task');
  for (const t of d.travel || []) if (t.date && t.status !== 'Adjudicado' && day(t.date) >= today) push(t.date, `${t.type || 'Viagem'}${t.flightNumber ? ` ${t.flightNumber}` : ''} por adjudicar/emitir`, 'fairSecTravel', 'travel');
  for (const s of d.accommodation || []) if (s.checkin && s.status !== 'Adjudicado' && day(s.checkin) >= today) push(s.checkin, `Hotel ${s.hotel || ''} por adjudicar`.trim(), 'fairSecStay', 'stay');
  for (const t of d.truck || []) if (t.date && day(t.date) >= today && (!t.plate || t.status !== 'Adjudicado')) push(t.date, `Camião ${t.company || ''}: ${t.status !== 'Adjudicado' ? 'por adjudicar' : 'sem matrícula'}`, 'fairSecTransport', 'truck');
  const team = (d.fair_team || []).filter(x => !x.archived && !/emitid|não aplic/i.test(x.badgeStatus || ''));
  if (team.length && f.buildStart && day(f.buildStart) >= today) push(addDays(day(f.buildStart), -3), `${team.length} ${team.length === 1 ? 'passe' : 'passes'} de montagem por emitir (3 dias antes)`, 'fairSecTeam', 'badge');
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function controlSummaryText(fair = {}, items = [], deadlines = [], fmtDate = v => v) {
  const h = overallHealth(items);
  const lines = [`${fair.name || 'Feira'} — Estado geral: ${ICON[h.state]} ${h.label} (${h.ok}/${h.total} áreas em dia)`, ''];
  items.forEach(([n, c, v]) => lines.push(`${ICON[c] || '•'} ${n}: ${v}`));
  if (deadlines.length) { lines.push('', 'Próximos 14 dias:'); deadlines.forEach(x => lines.push(`• ${fmtDate(x.date)}${x.late ? ' (atrasado)' : ''} — ${x.text}`)); }
  return lines.join('\n');
}

export function controlMapSectionHtml(items = [], { d = {}, esc = v => String(v ?? ''), fmtDate = v => v } = {}) {
  const h = overallHealth(items);
  const dl = upcomingDeadlines(d);
  const sq = items.map(([n, c, v]) => {
    const fix = FIX[n], j = JUMP[n];
    return `<div class="cm-sq ${c}" ${j ? `data-fair-jump="${j}"` : ''}><span>${esc(n)}</span><b>${esc(v)}</b>${c !== 'ok' && fix ? `<button type="button" class="cm-fix" data-control-fix="${fix[0]}">${esc(fix[1])} →</button>` : ''}</div>`;
  }).join('');
  return `<section class="card fair-span2" id="fairSecControl"><div class="card-head"><div><h4>Mapa de Controlo</h4><small>Clica num quadrado para ir à secção; "→" abre logo a janela certa.</small></div><div class="actions"><span class="cm-health ${h.state}">${ICON[h.state]} ${h.label} · ${h.ok}/${h.total}</span><button type="button" class="btn" id="cmQuickBtn" title="Também com a tecla +">＋ Criar <kbd>+</kbd></button><button type="button" class="btn" id="cmCopySummary" title="Resumo do estado da feira para enviar à direção">📋 Copiar resumo</button></div></div>
    <div class="control-map cm-grid">${sq}</div>
    <div class="cm-next"><b>Próximos 14 dias</b>${dl.length ? `<ul>${dl.map(x => `<li class="${x.late ? 'late' : ''}" ${x.target ? `data-fair-jump="${x.target}"` : ''}><span>${fmtDate(x.date)}${x.late ? ' · atrasado' : ''}</span>${esc(x.text)}</li>`).join('')}</ul>` : '<p class="muted">Sem prazos nos próximos 14 dias.</p>'}</div>
  </section>`;
}

export function bindControlMap(root, { items = [], d = {}, fmtDate = v => v, toast = () => {} } = {}) {
  const sec = root?.querySelector('#fairSecControl');
  if (!sec) return;
  sec.addEventListener('click', e => {
    const b = e.target.closest('[data-control-fix]');
    if (!b) return;
    e.stopPropagation();
    const el = document.querySelector(b.dataset.controlFix);
    if (!el) return toast('Esta ação está no menu "Mais" do topo da feira.');
    if (el.tagName === 'SECTION') el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else el.click();
  }, true);
  sec.querySelector('#cmCopySummary')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(controlSummaryText(d.fair, items, upcomingDeadlines(d), fmtDate)); toast('Resumo copiado — cola no e-mail ou WhatsApp'); } catch { toast('Não foi possível copiar'); }
  });
  bindQuickAdd();
  sec.querySelector('#cmQuickBtn')?.addEventListener('click', openQuickAdd);
  // Primeira abertura da feira nesta sessão: se houver uma área crítica (vermelha), vai direto a ela.
  try {
    const key = 'slFairOpened:' + (d.fair?.id || '');
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1');
      const bad = items.find(([n, c]) => c === 'bad' && JUMP[n]);
      const target = bad && document.getElementById(JUMP[bad[0]]);
      if (target) setTimeout(() => { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); target.classList.add('cm-flash'); setTimeout(() => target.classList.remove('cm-flash'), 1800); }, 250);
    }
  } catch {}
}

// Tecla "+" na ficha da Feira: menu rápido para criar qualquer coisa (só fora de campos de texto e sem janela aberta).
export const QUICK_ADD = [
  ['#fairAddTravel', '✈️ Viagem / Hotel / Carro'], ['#fairAddStay', '🏨 Alojamento'], ['#fairAddTruck', '🚛 Camião'],
  ['#fairAddTransportDoc', '📄 Documento de transporte'], ['#fairAddProject', '📐 Projeto / Stand'], ['#fairAddPoint', '📋 Tarefa / ponto'],
  ['#fairAddFile', '📎 Ficheiro'], ['#fairAddContact', '👤 Contacto'], ['#fairAddOccurrence', '⚠️ Ocorrência']
];
let quickBound = false;
function bindQuickAdd() {
  if (quickBound) return;
  quickBound = true;
  document.addEventListener('keydown', e => {
    if (e.key !== '+' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!document.querySelector('#fairSecControl') || document.querySelector('#modal')) return;
    if (e.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    e.preventDefault();
    openQuickAdd();
  });
}
export function openQuickAdd() {
  document.querySelector('#cmQuick')?.remove();
  const box = document.createElement('div');
  box.id = 'cmQuick';
  box.className = 'cm-quick';
  box.innerHTML = `<div class="cm-quick-box" role="menu"><b>Criar na feira</b>${QUICK_ADD.filter(([id]) => document.querySelector(id)).map(([id, l], i) => `<button type="button" data-quick="${id}">${i < 9 ? `<kbd>${i + 1}</kbd>` : ''}${l}</button>`).join('')}<small>Esc para fechar</small></div>`;
  document.body.appendChild(box);
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey, true); };
  const run = id => { close(); document.querySelector(id)?.click(); };
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    const n = Number(e.key);
    if (n >= 1 && n <= 9) { const b = box.querySelectorAll('[data-quick]')[n - 1]; if (b) { e.preventDefault(); run(b.dataset.quick); } }
  };
  document.addEventListener('keydown', onKey, true);
  box.addEventListener('click', e => { const b = e.target.closest('[data-quick]'); if (b) run(b.dataset.quick); else if (e.target === box) close(); });
  box.querySelector('[data-quick]')?.focus();
}
