// Secções HTML estruturadas para o Dossier Operacional A4 (sem manipulação DOM).
import { __pl } from './pl.js';

export function dossierTable(esc, headers, rows) {
  return (
    `<table><thead><tr>${headers.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>` +
    (rows.length
      ? rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v ?? '—')}</td>`).join('')}</tr>`).join('')
      : `<tr><td colspan="${headers.length}" class="empty-cell">Sem registos.</td></tr>`) +
    `</tbody></table>`
  );
}

export function dossierSection(title, body, badge = '') {
  const bHtml = badge ? `<span class="sec-count">${badge}</span>` : '';
  return `<section class="dos-sec"><div class="dos-sec-head"><h2>${title}</h2>${bHtml}</div>${body}</section>`;
}

export function dossierFinanceBreakdownHtml(d, { esc, euro }) {
  const budgets = d.budget || [];
  const costs = d.cost || [];
  const projects = d.project || [];
  const cats = new Map();
  const touch = (k) => {
    if (!cats.has(k)) cats.set(k, { budget: 0, adj: 0, spent: 0 });
    return cats.get(k);
  };
  for (const b of budgets) touch(b.category || 'Outros').budget += Number(b.amount || 0);
  for (const c of costs) {
    const r = touch(c.category || 'Outros');
    if (c.costStage === 'Adjudicado') r.adj += Number(c.amount || 0);
    else r.spent += Number(c.amount || 0);
  }
  const catRows = [...cats.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], 'pt'))
    .map(([k, v]) => {
      const comp = v.adj + v.spent;
      return [k, euro(v.budget), euro(v.adj), euro(v.spent), euro(v.budget - comp)];
    });
  const projById = new Map(projects.map((p) => [String(p.id), p]));
  const standTotals = new Map();
  for (const b of budgets) {
    if (!b.projectId) continue;
    const pid = String(b.projectId);
    if (!standTotals.has(pid)) standTotals.set(pid, { budget: 0, adj: 0, spent: 0 });
    standTotals.get(pid).budget += Number(b.amount || 0);
  }
  for (const c of costs) {
    if (!c.projectId) continue;
    const pid = String(c.projectId);
    if (!standTotals.has(pid)) standTotals.set(pid, { budget: 0, adj: 0, spent: 0 });
    const row = standTotals.get(pid);
    if (c.costStage === 'Adjudicado') row.adj += Number(c.amount || 0);
    else row.spent += Number(c.amount || 0);
  }
  const standFinRows = [...standTotals.entries()].map(([pid, v]) => {
    const p = projById.get(pid);
    return [
      p?.projectName || p?.name || pid,
      euro(v.budget),
      euro(v.adj),
      euro(v.spent),
      euro(v.budget - v.adj - v.spent),
    ];
  });
  return (
    dossierTable(esc, ['Rubrica', 'Orçamento', 'Adjudicado', 'Gasto / Real', 'Saldo'], catRows) +
    (standFinRows.length
      ? `<h3 class="sub-h">Resumo por Stand</h3>` +
        dossierTable(esc, ['Stand / Projeto', 'Orçamento', 'Adjudicado', 'Gasto', 'Saldo'], standFinRows)
      : '')
  );
}

export function dossierLogisticsSectionsHtml(d, { wm, sm, esc, fmtDate, euro }) {
  const sec = dossierSection;
  const tbl = (h, r) => dossierTable(esc, h, r);
  const f = d.fair || {};
  const docsAll = d.fair_transport_doc || [];
  const quotes = docsAll.filter((x) => x.docType === 'freight_quote');
  const cars = docsAll.filter(
    (x) => x.docType === 'support_van' && /aluguer/i.test(String(x.ownership || '')),
  );
  const handling = docsAll.filter((x) => x.docType === 'forklift' || x.docType === 'empties' || x.empties);
  const accessDocs = docsAll.filter(
    (x) =>
      x.docType !== 'freight_quote' &&
      x.docType !== 'forklift' &&
      x.docType !== 'empties' &&
      !(x.docType === 'support_van' && /aluguer/i.test(String(x.ownership || ''))),
  );
  const team = (d.fair_team || [])
    .map((x) => ({ ...x, worker: wm.get(String(x.workerId)) }))
    .filter((x) => x.worker);

  const instrHtml = f.missionInstructions
    ? sec('Instruções Operacionais', `<div class="instr-card">${esc(f.missionInstructions)}</div>`)
    : '';

  const standsHtml = sec(
    'Projetos & Stands',
    tbl(
      ['Projeto', 'Cliente', 'Pavilhão', 'Stand', 'Notas'],
      (d.project || []).map((x) => [x.projectName || x.name, x.client, x.hall, x.stand, x.notes]),
    ),
    `${(d.project || []).length}`,
  );

  const teamHtml = sec(
    'Equipa & Credenciação',
    tbl(
      ['Nome', 'Função', 'Empresa', 'Passe Montagem', 'Passe Expositor'],
      team.map((x) => [
        x.worker.name,
        x.role || x.worker.role,
        x.worker.company,
        [x.badgeStatus || 'Por pedir', x.badgeRef].filter(Boolean).join(' · '),
        [x.exhibitorBadgeStatus || 'Não aplicável', x.exhibitorBadgeRef].filter(Boolean).join(' · '),
      ]),
    ),
    `${team.length}`,
  );

  const travelHtml = sec(
    'Viagens, Alojamento & Rent-a-car',
    tbl(
      ['Tipo', 'Data / Hora', 'Companhia / Voo', 'Rota', 'Passageiros'],
      (d.travel || []).map((x) => [
        x.type,
        `${fmtDate(x.date)}${x.time ? ` · ${[x.time, x.arrivalTime].filter(Boolean).join('-')}` : ''}`,
        [x.company, String(x.flightNumber || x.flight || '').replace(/^voo\s*/i, '')]
          .filter(Boolean)
          .join(' · '),
        x.origin || x.destination
          ? `${x.origin || '?'}${x.stopover ? ` (via ${x.stopover})` : ''} → ${x.destination || '?'}`
          : '—',
        (x.workerIds || [x.workerId])
          .filter(Boolean)
          .map((id) => wm.get(String(id))?.name || id)
          .join(', '),
      ]),
    ) +
      `<h3 class="sub-h">Alojamento</h3>` +
      tbl(
        ['Hotel', 'Check-in', 'Check-out', 'Estado', 'Hóspedes'],
        (d.accommodation || []).map((x) => [
          x.hotel,
          fmtDate(x.checkin),
          fmtDate(x.checkout),
          x.status || 'Em Cotação',
          (x.workerIds || []).map((id) => wm.get(String(id))?.name || id).join(', '),
        ]),
      ) +
      (cars.length
        ? `<h3 class="sub-h">Rent-a-car</h3>` +
          tbl(
            ['Empresa', 'Viatura', 'Levantamento', 'Entrega', 'Ref.', 'Valor'],
            cars.map((c) => [
              c.rentalCompany,
              c.vanType,
              [fmtDate(c.pickupDate), c.pickupTime, c.pickupLocation].filter(Boolean).join(' · '),
              [fmtDate(c.returnDate), c.returnTime, c.returnLocation].filter(Boolean).join(' · '),
              c.rentalRef,
              euro(c.rentalCost || 0),
            ]),
          )
        : ''),
    `${(d.travel || []).length + (d.accommodation || []).length + cars.length}`,
  );

  const transportHtml = sec(
    'Transportes, Viaturas & Logística de Pavilhão',
    tbl(
      ['Transportadora', 'Matrícula', 'Motorista', 'Data / Hora', 'Passe / Slot', 'Estado'],
      (d.truck || []).map((t) => [
        t.company,
        t.plate,
        t.driver,
        `${fmtDate(t.date)}${t.time ? ` · ${t.time}` : ''}`,
        [t.passStatus, t.passSlot].filter(Boolean).join(' · '),
        t.status || 'Em Cotação',
      ]),
    ) +
      (quotes.length
        ? `<h3 class="sub-h">Cotações de Frete</h3>` +
          tbl(
            ['Transportadora', 'Rota / LDM', 'Valor Total', 'Estado'],
            quotes.map((q) => [
              q.carrier,
              [q.route || 'Ida / Volta', q.ldm ? `${q.ldm} LDM` : ''].filter(Boolean).join(' · '),
              euro(q.priceTotal || 0),
              q.status || 'Recebida',
            ]),
          )
        : '') +
      (handling.length || accessDocs.length
        ? `<h3 class="sub-h">Empilhadores, Vazios & Acessos</h3>` +
          tbl(
            ['Tipo', 'Referência / Empresa', 'Volume / LDM', 'Notas'],
            [...handling, ...accessDocs].map((h) => [
              h.handlingKind || h.docType || 'Logística',
              [h.company || h.vendor || h.ref, h.plate].filter(Boolean).join(' · '),
              h.volumeM3 ? `${h.volumeM3} m³` : h.ldm ? `${h.ldm} LDM` : '—',
              h.notes,
            ]),
          )
        : ''),
    `${(d.truck || []).length}`,
  );

  const invRows = (d.invoice || []).map((inv) => [
    inv.number,
    sm.get(String(inv.supplierId))?.name || inv.vendor,
    fmtDate(inv.dueDate || inv.date),
    inv.status || 'Recebida',
    euro(inv.amount || 0),
  ]);
  const invoicesHtml = invRows.length
    ? `<h3 class="sub-h">Faturas (${invRows.length})</h3>` +
      tbl(['N.º Fatura', 'Fornecedor', 'Data / Venc.', 'Estado', 'Valor'], invRows)
    : '';

  const docsHtml = sec(
    'Índice de Documentos Anexados',
    tbl(
      ['Ficheiro', 'Categoria', 'Origem', 'Tamanho'],
      (d.files || []).map((x) => [
        x.file_name,
        x.category || 'Documento',
        x.entity_type || 'fair',
        `${(Number(x.size || 0) / 1024).toFixed(1)} KB`,
      ]),
    ) +
      `<p class="note-muted">Usa “📦 Dossier + Anexos (ZIP)” no topo para guardar o dossier e todos os ${__pl(
        (d.files || []).length,
        'ficheiro',
        'ficheiros',
      )} numa pasta compactada.</p>`,
    `${(d.files || []).length}`,
  );

  return { instrHtml, standsHtml, teamHtml, travelHtml, transportHtml, invoicesHtml, docsHtml };
}
