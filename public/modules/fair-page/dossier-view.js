import {
  dossierTable,
  dossierSection,
  dossierFinanceBreakdownHtml,
  dossierLogisticsSectionsHtml,
} from './dossier-sections.js';

const CSS = `
  *{box-sizing:border-box}
  body{font:13px "Segoe UI",Arial,sans-serif;color:#0f172a;background:#f1f5f9;margin:0}
  .page{max-width:1020px;margin:20px auto;background:#fff;padding:34px;border-radius:12px;
    box-shadow:0 6px 24px rgba(15,23,42,.08)}
  .cover{background:linear-gradient(135deg,#0f172a,#1e293b);color:#fff;padding:28px;border-radius:10px;
    margin-bottom:20px}
  .brand{font-size:11px;font-weight:800;letter-spacing:.14em;color:#93c5fd;text-transform:uppercase}
  .cover h1{font-size:34px;margin:8px 0 4px}
  .cover-sub{color:#cbd5e1;margin:0 0 16px;font-size:14px}
  .meta{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
  .meta div{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);border-radius:8px;padding:10px 12px}
  .meta small{display:block;color:#94a3b8;text-transform:uppercase;font-size:10px;letter-spacing:.06em}
  .meta b{display:block;margin-top:4px;font-size:13px;color:#fff}
  .gen-at{margin:12px 0 0;font-size:11px;color:#94a3b8}
  .no-print{display:flex;gap:8px;flex-wrap:wrap;padding:0 0 18px;border-bottom:1px solid #e2e8f0;margin-bottom:18px}
  .dos-btn{border:1px solid #cbd5e1;background:#fff;color:#0f172a;padding:8px 14px;border-radius:8px;
    font:600 13px/1.2 inherit;cursor:pointer}
  .dos-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
  .dos-sec{break-inside:avoid;margin:22px 0}
  .dos-sec-head{display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #e2e8f0;
    padding-bottom:6px;margin-bottom:10px}
  h2{font-size:15px;margin:0;text-transform:uppercase;letter-spacing:.04em;color:#1e293b}
  .sub-h{font-size:12.5px;margin:14px 0 6px;color:#334155;text-transform:uppercase;letter-spacing:.03em}
  .sec-count{font-size:11px;font-weight:700;background:#e2e8f0;color:#334155;padding:2px 8px;border-radius:99px}
  table{width:100%;border-collapse:collapse;font-size:11.5px}
  th,td{border:1px solid #e2e8f0;padding:7px 9px;text-align:left;vertical-align:top}
  th{background:#f8fafc;color:#475569;font-size:10.5px;text-transform:uppercase}
  .empty-cell{color:#94a3b8;font-style:italic}
  .summary{display:grid;grid-template-columns:repeat(6,1fr);gap:8px}
  .summary div{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px}
  .summary b{display:block;font-size:17px;color:#0f172a}
  .summary span{font-size:11px;color:#64748b}
  .instr-card{background:#eff6ff;border:1px solid #bfdbfe;border-left:4px solid #2563eb;border-radius:8px;
    padding:12px 14px;white-space:pre-line;line-height:1.5}
  .fin-bar,.note-muted{font-size:12px;color:#475569;margin:10px 0 0}
  .alert{padding:8px 10px;background:#fff7ed;border-left:4px solid #f97316;margin:5px 0;border-radius:4px}
  .ok{padding:8px 10px;background:#ecfdf5;border-left:4px solid #22c55e;border-radius:4px}
  @media (max-width:800px){.summary{grid-template-columns:repeat(2,1fr)}.meta{grid-template-columns:1fr}}
  @media print{
    body{background:#fff}.no-print{display:none!important}.page{box-shadow:none;padding:0;margin:0;max-width:none}
    .cover{-webkit-print-color-adjust:exact;print-color-adjust:exact}
    @page{size:A4;margin:12mm}
  }
`;

export function openFairDossierImpl(d, r, ctx, targetWindow = null) {
  const { esc, fmtDate, euro, fairBounds, toast, api, downloadText } = ctx;
  const f = d.fair || {};
  const wm = new Map((d.workers || []).map((x) => [String(x.id), x]));
  const sm = new Map((d.suppliers || []).map((x) => [String(x.id), x]));
  const team = (d.fair_team || [])
    .map((x) => ({ ...x, worker: wm.get(String(x.workerId)) }))
    .filter((x) => x.worker);
  const budget = (d.budget || []).reduce((n, x) => n + Number(x.amount || 0), 0);
  const spent = (d.cost || [])
    .filter((x) => x.costStage !== 'Adjudicado')
    .reduce((n, x) => n + Number(x.amount || 0), 0);
  const adjudicated = (d.cost || [])
    .filter((x) => x.costStage === 'Adjudicado')
    .reduce((n, x) => n + Number(x.amount || 0), 0);
  const b = fairBounds(f);
  const fmtPhase = (value) => {
    if (!value) return '—';
    const text = fmtDate(value);
    const m = String(value).match(/[T ](\d{2}:\d{2})/);
    return m ? `${text} · ${m[1]}` : text;
  };
  const timeline = [
    ['Antecipação', f.anticipationStart, f.anticipationEnd],
    ['Montagem', f.buildStart, f.buildEnd],
    ['Feira', f.eventStart, f.eventEnd],
    ['Desmontagem', f.dismantleStart, f.dismantleEnd],
  ].filter(([, a, z]) => a || z);

  const tbl = (h, rows) => dossierTable(esc, h, rows);
  const sec = dossierSection;
  const blocks = dossierLogisticsSectionsHtml(d, { wm, sm, esc, fmtDate, euro });
  const finTable = dossierFinanceBreakdownHtml(d, { esc, euro });
  const place = [f.venue, f.city, f.country, f.address].filter(Boolean).join(' · ');

  const summaryHtml =
    `<div class="summary">` +
    `<div><b>${(d.project || []).length}</b><span>Stands</span></div>` +
    `<div><b>${team.length}</b><span>Equipa</span></div>` +
    `<div><b>${(d.truck || []).length}</b><span>Camiões</span></div>` +
    `<div><b>${euro(budget)}</b><span>Orçamento</span></div>` +
    `<div><b>${euro(adjudicated)}</b><span>Adjudicado</span></div>` +
    `<div><b>${euro(adjudicated + spent)}</b><span>Comprometido</span></div></div>`;

  const finHtml =
    finTable +
    `<h3 class="sub-h">Movimentos de Custos</h3>` +
    tbl(
      ['Fase', 'Categoria', 'Descrição', 'Fornecedor', 'Valor'],
      (d.cost || []).map((x) => [
        x.costStage,
        x.category,
        x.description,
        sm.get(String(x.supplierId))?.name || x.vendor,
        euro(x.amount),
      ]),
    ) +
    blocks.invoicesHtml +
    `<p class="fin-bar"><b>Orçamento:</b> ${euro(budget)} · <b>Adjudicado:</b> ${euro(adjudicated)} · ` +
    `<b>Gasto:</b> ${euro(spent)} · <b>Disponível:</b> ${euro(budget - adjudicated - spent)}</p>`;

  const html =
    `<!doctype html><html lang="pt"><head><meta charset="utf-8">` +
    `<title>Dossier - ${esc(f.name || 'Feira')}</title><style>${CSS}</style></head><body>` +
    `<div class="page"><div class="cover"><div class="brand">DOSSIER OPERACIONAL</div>` +
    `<h1>${esc(f.name || 'Feira')}</h1><p class="cover-sub">${esc(place || '—')}</p>` +
    `<div class="meta"><div><small>Operação</small><b>${fmtDate(b.start)} → ${fmtDate(b.end)}</b></div>` +
    `<div><small>Estado</small><b>${esc(f.state || '—')}</b></div>` +
    `<div><small>Preparação</small><b>${r.score}%</b></div></div>` +
    `<p class="gen-at">Gerado em ${new Date().toLocaleString('pt-PT')}</p></div>` +
    `<div class="no-print">` +
    `<button class="dos-btn primary" id="dossierPrint">🖨️ Imprimir / Guardar PDF</button>` +
    `<button class="dos-btn" id="dossierDownloadHtml">📄 Guardar HTML</button>` +
    `<button class="dos-btn" id="dossierExportZip">📦 Dossier + Anexos (ZIP)</button>` +
    `</div>` +
    sec('Resumo Executivo', summaryHtml) +
    blocks.instrHtml +
    (timeline.length
      ? sec(
          'Timeline Operacional',
          tbl(
            ['Fase', 'Início', 'Fim'],
            timeline.map(([n, s, e]) => [n, fmtPhase(s), fmtPhase(e)]),
          ),
        )
      : '') +
    blocks.standsHtml +
    blocks.teamHtml +
    blocks.travelHtml +
    blocks.transportHtml +
    sec('Orçamento, Custos & Faturas', finHtml) +
    sec(
      'Tarefas & Requisitos',
      tbl(
        ['Tipo', 'Ponto', 'Prazo', 'Estado'],
        [
          ...(d.task || []).map((x) => ['Tarefa', x.title, fmtDate(x.due), x.state]),
          ...(d.requirement || []).map((x) => ['Requisito', x.title, fmtDate(x.due), x.state]),
        ],
      ),
    ) +
    sec(
      'Critérios de Preparação',
      tbl(
        ['Critério', 'Estado'],
        (r.preparation?.criteria || []).map((c) => [
          c.label,
          !c.applicable
            ? 'Não aplicável'
            : c.completion === 1
              ? 'Concluído'
              : c.completion === 0
                ? 'Por preparar'
                : `${Math.round(c.completion * 100)}%`,
        ]),
      ) + `<p class="fin-bar">Preparação: <b>${r.score}%</b></p>`,
    ) +
    blocks.docsHtml +
    sec(
      'Situação & Bloqueios',
      (r.issues || []).length
        ? r.issues.map((x) => `<div class="alert">⚠ ${esc(x)}</div>`).join('')
        : '<div class="ok">✓ Sem bloqueios operacionais detetados.</div>',
    ) +
    `</div></body></html>`;

  const w = targetWindow || window.open('about:blank', '_blank');
  if (!w) return toast?.('Não foi possível abrir o dossier.');
  w.document.open();
  w.document.write(html);
  w.document.close();
  const slug =
    String(f.name || 'feira')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'feira';
  const pb = w.document.getElementById('dossierPrint');
  if (pb) pb.onclick = () => w.print();
  const hb = w.document.getElementById('dossierDownloadHtml');
  if (hb) hb.onclick = () => downloadText?.(`dossier-${slug}.html`, html, 'text/html;charset=utf-8');
  const zb = w.document.getElementById('dossierExportZip');
  if (zb) {
    zb.onclick = async () => {
      if (!api) return toast?.('Exportação ZIP indisponível.');
      zb.disabled = true;
      try {
        const res = await api('/attachments/bundle-ticket', {
          method: 'POST',
          json: {
            fairId: f.id,
            name: `dossier-${slug}`,
            extraFiles: [{ name: `00_Dossier_${slug}.html`, content: html }],
          },
        });
        if (res?.ticket) {
          const a = document.createElement('a');
          a.href = `/api/attachments/bundle-download?ticket=${encodeURIComponent(res.ticket)}`;
          a.download = '';
          document.body.appendChild(a);
          a.click();
          a.remove();
          toast?.('Dossier + Anexos exportados em ZIP');
        }
      } finally {
        zb.disabled = false;
      }
    };
  }
  try {
    w.focus();
  } catch {}
}
