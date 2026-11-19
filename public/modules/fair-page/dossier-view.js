export function openFairDossierImpl(d, r, ctx, targetWindow = null) {
  const { esc, fmtDate, euro, fairBounds, toast } = ctx;
  const f = d.fair,
    wm = new Map(d.workers.map((x) => [String(x.id), x])),
    sm = new Map(d.suppliers.map((x) => [String(x.id), x])),
    team = d.fair_team.map((x) => ({ ...x, worker: wm.get(String(x.workerId)) })).filter((x) => x.worker),
    budget = d.budget.reduce((n, x) => n + Number(x.amount || 0), 0),
    spent = d.cost.filter((x) => x.costStage !== 'Adjudicado').reduce((n, x) => n + Number(x.amount || 0), 0),
    adjudicated = d.cost
      .filter((x) => x.costStage === 'Adjudicado')
      .reduce((n, x) => n + Number(x.amount || 0), 0),
    b = fairBounds(f);
  const fmtPhase = (value) => {
      if (!value) return '—';
      const text = fmtDate(value),
        m = String(value).match(/[T ](\d{2}:\d{2})/);
      return m ? `${text} · ${m[1]}` : text;
    },
    timeline = [
      ['Antecipação', f.anticipationStart, f.anticipationEnd],
      ['Montagem', f.buildStart, f.buildEnd],
      ['Feira', f.eventStart, f.eventEnd],
      ['Desmontagem', f.dismantleStart, f.dismantleEnd],
    ].filter(([, a, z]) => a || z);
  const section = (title, body) => `<section><h2>${title}</h2>${body}</section>`,
    table = (headers, rows) =>
      `<table><thead><tr>${headers.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${
        rows.length
          ? rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v ?? '—')}</td>`).join('')}</tr>`).join('')
          : `<tr><td colspan="${headers.length}">Sem registos.</td></tr>`
      }</tbody></table>`;
  const html =
    `<!doctype html><html><head><meta charset="utf-8">` +
    `<title>Dossier - ${esc(f.name || 'Feira')}</title>` +
    `<style>body{font:13px Arial;color:#17202a;margin:0}.page{max-width:1000px;margin:auto;padding:36px}.cover{min-height:900px;display:flex;` +
    `flex-direction:column;justify-content:space-between;border-bottom:3px solid ` +
    `#111827}.brand{font-size:14px;font-weight:800;letter-spacing:.12em}.cover h1{font-size:42px;margin:30px 0 ` +
    `8px}.muted{color:#64748b}.meta{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.meta div{border:1px solid ` +
    `#e5e7eb;border-radius:8px;padding:12px}.meta small{display:block;color:#64748b;text-transform:uppercase;font-size:10px}.meta ` +
    `b{display:block;margin-top:4px}section{break-inside:avoid;margin:28px 0}h2{font-size:17px;border-bottom:1px solid ` +
    `#cbd5e1;padding-bottom:7px}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border-bottom:1px solid ` +
    `#e5e7eb;padding:8px;text-align:left}th{background:#f8fafc}.summary{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}.summary ` +
    `div{background:#f8fafc;border-radius:8px;padding:10px}.summary b{display:block;font-size:18px}.alert{padding:8px ` +
    `10px;background:#fff7ed;border-left:4px solid #f97316;margin:5px 0}.ok{padding:8px 10px;background:#ecfdf5;border-left:4px solid #22c55e}@media ` +
    `print{.no-print{display:none}.page{padding:0;max-width:none}.cover{min-height:260mm}@page{size:A4;margin:12mm}}</style></head><body>` +
    `<div class="page"><div class="cover"><div><div class="brand">DOSSIER OPERACIONAL</div><h1>${esc(f.name || 'Feira')}</h1><p class="muted">${esc(
      [f.city, f.country, f.venue].filter(Boolean).join(' · '),
    )}</p></div><div class="meta"><div><small>Operação</small>` +
    `<b>${fmtDate(b.start)} ` +
    `→ ${fmtDate(b.end)}</b></div><div><small>Estado</small>` +
    `<b>${esc(f.state || '—')}</b></div><div><small>Preparação</small>` +
    `<b>${r.score}%</b></div></div>` +
    `<p class="muted">Gerado em ${new Date().toLocaleString('pt-PT')}</p></div><div class="no-print" style="padding:16px 0">` +
    `<button id="dossierPrint">Imprimir / Guardar PDF</button></div>${section(
      'Resumo',
      `<div class="summary"><div><b>${d.project.length}</b><span>Projetos</span></div><div>` +
        `<b>${team.length}</b><span>Equipa</span></div><div>` +
        `<b>${d.travel.length}</b><span>Viagens</span></div><div>` +
        `<b>${euro(budget)}</b><span>Orçamento</span></div><div>` +
        `<b>${euro(adjudicated + spent)}</b><span>Comprometido</span></div></div>`,
    )}${
      timeline.length
        ? section(
            'Timeline',
            table(
              ['Fase', 'Início', 'Fim'],
              timeline.map(([name, start, end]) => [name, fmtPhase(start), fmtPhase(end)]),
            ),
          )
        : ''
    }${section(
      'Projetos / Stands',
      table(
        ['Projeto', 'Cliente', 'Pavilhão', 'Stand'],
        d.project.map((x) => [x.projectName || x.name, x.client, x.hall, x.stand]),
      ),
    )}${section(
      'Equipa',
      table(
        ['Nome', 'Função', 'Empresa'],
        team.map((x) => [x.worker.name, x.role || x.worker.role, x.worker.company]),
      ),
    )}${section(
      'Viagens',
      table(
        ['Tipo', 'Data', 'Hora', 'Companhia', 'N.º Voo', 'Origem → Destino', 'Pessoas'],
        d.travel.map((x) => [
          x.type,
          fmtDate(x.date),
          x.time,
          x.company,
          String(x.flightNumber || x.flight || '').replace(/^voo\s*/i, '') || '—',
          x.origin || x.destination ? `${x.origin || '?'} → ${x.destination || '?'}` : '—',
          (x.workerIds || [x.workerId])
            .filter(Boolean)
            .map((id) => wm.get(String(id))?.name || id)
            .join(', '),
        ]),
      ),
    )}${section(
      'Alojamento',
      table(
        ['Hotel', 'Check-in', 'Check-out', 'Pessoas'],
        d.accommodation.map((x) => [
          x.hotel,
          fmtDate(x.checkin),
          fmtDate(x.checkout),
          (x.workerIds || []).map((id) => wm.get(String(id))?.name || id).join(', '),
        ]),
      ),
    )}${section(
      'Orçamento & Custos',
      table(
        ['Fase', 'Categoria', 'Descrição', 'Fornecedor', 'Valor'],
        d.cost.map((x) => [
          x.costStage,
          x.category,
          x.description,
          sm.get(String(x.supplierId))?.name || x.vendor,
          euro(x.amount),
        ]),
      ) +
        `<p><b>Orçamento:</b> ${euro(budget)} · <b>Adjudicado:</b> ${euro(adjudicated)} · <b>Gasto:</b> ${euro(spent)} · <b>Disponível:</b> ${euro(budget - adjudicated - spent)}</p>`,
    )}${section(
      'Tarefas & Requisitos',
      table(
        ['Tipo', 'Ponto', 'Prazo', 'Estado'],
        [
          ...d.task.map((x) => ['Tarefa', x.title, fmtDate(x.due), x.state]),
          ...d.requirement.map((x) => ['Requisito', x.title, fmtDate(x.due), x.state]),
        ],
      ),
    )}${section(
      'Preparação',
      table(
        ['Critério', 'Estado'],
        r.preparation.criteria.map((c) => [
          c.label,
          !c.applicable
            ? 'Não aplicável'
            : c.completion === 1
              ? 'Concluído'
              : c.completion === 0
                ? 'Por preparar'
                : Math.round(c.completion * 100) + '%',
        ]),
      ) +
        `<p>Preparação: ${r.score}% · Os critérios não aplicáveis são excluídos do cálculo. Os bloqueios são apresentados separadamente.</p>`,
    )}${section(
      'Situação',
      r.issues.length
        ? r.issues.map((x) => `<div class="alert">⚠ ${esc(x)}</div>`).join('')
        : '<div class="ok">✓ Sem bloqueios operacionais detetados.</div>',
    )}</div></body></html>`;
  const w = targetWindow || window.open('about:blank', '_blank');
  if (!w) return toast('Não foi possível abrir o dossier.');
  w.document.open();
  w.document.write(html);
  w.document.close();
  const printButton = w.document.getElementById('dossierPrint');
  if (printButton) printButton.onclick = () => w.print();
  try {
    w.focus();
  } catch {}
}
