import { askText } from './ask-dialog.js';
// Stand Logistics — Painel Rápido de Vencimentos & Faturas por Receber (Reconciliação de Custos e Faturas)

const isPaidStatus = (st) => ['Paga', 'Pago'].includes(String(st || '').trim());

export function analyzePayablesAndMissingInvoices({
  invoices = [],
  costs = [],
  fairs = [],
  suppliers = [],
  projects = [],
  today = new Date().toISOString().slice(0, 10),
} = {}) {
  const fm = new Map((fairs || []).map((f) => [String(f.id), f]));
  const sm = new Map((suppliers || []).map((s) => [String(s.id), s]));
  const pm = new Map((projects || []).map((p) => [String(p.id), p]));
  const cm = new Map((costs || []).map((c) => [String(c.id), c]));

  const todayMs = new Date(today + 'T12:00:00').getTime();
  const daysUntil = (iso) => {
    const s = String(iso || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    return Math.round((new Date(s + 'T12:00:00').getTime() - todayMs) / 86400000);
  };

  const overdueInvoices = [];
  const dueSoonInvoices = [];
  const upcomingInvoices = [];
  const linkedCostIds = new Set();

  for (const inv of invoices || []) {
    if (inv.archived) continue;
    if (inv.costId) linkedCostIds.add(String(inv.costId));
    if (isPaidStatus(inv.status || inv.state)) continue;

    const cost = cm.get(String(inv.costId));
    const supId = String(inv.supplierId || cost?.supplierId || '');
    const supplierName = sm.get(supId)?.name || cost?.vendor || 'Fornecedor';
    const fairName = fm.get(String(inv.fairId || cost?.fairId || ''))?.name || 'Geral';
    const amount = Number(inv.amount || cost?.amount || 0);
    const d = daysUntil(inv.dueDate);

    const enriched = {
      ...inv,
      supplierId: supId,
      supplierName,
      fairName,
      amount,
      daysToDue: d,
    };

    if (d !== null && d < 0) {
      overdueInvoices.push(enriched);
    } else if (d !== null && d <= 7) {
      dueSoonInvoices.push(enriched);
    } else {
      upcomingInvoices.push(enriched);
    }
  }

  overdueInvoices.sort((a, b) => (a.daysToDue ?? 0) - (b.daysToDue ?? 0));
  dueSoonInvoices.sort((a, b) => (a.daysToDue ?? 99) - (b.daysToDue ?? 99));

  const missingInvoices = [];
  for (const c of costs || []) {
    if (c.archived) continue;
    const amount = Number(c.amount || 0);
    if (amount <= 0) continue;
    if (c.invoiceId || c.invoiceNumber || linkedCostIds.has(String(c.id))) continue;

    const supId = String(c.supplierId || '');
    const supplierName = sm.get(supId)?.name || c.vendor || 'Sem fornecedor';
    const fairName = fm.get(String(c.fairId || ''))?.name || 'Geral';
    const projectName = pm.get(String(c.projectId || ''))?.projectName || '';

    missingInvoices.push({
      ...c,
      supplierId: supId,
      supplierName,
      fairName,
      projectName,
      amount,
    });
  }

  missingInvoices.sort((a, b) => b.amount - a.amount);

  return {
    today,
    overdueInvoices,
    dueSoonInvoices,
    upcomingInvoices,
    missingInvoices,
    overdueTotal: overdueInvoices.reduce((n, x) => n + x.amount, 0),
    dueSoonTotal: dueSoonInvoices.reduce((n, x) => n + x.amount, 0),
    missingInvoiceTotal: missingInvoices.reduce((n, x) => n + x.amount, 0),
    urgentCount: overdueInvoices.length + dueSoonInvoices.length,
  };
}

export function formatPayablesSummaryText(
  report,
  { euro = (v) => `${Number(v || 0).toFixed(2)} €`, fmtDate = (v) => v || '—' } = {},
) {
  const lines = [];
  lines.push(`💶 MAPA DE VENCIMENTOS & FATURAS EM FALTA (${fmtDate(report.today)})`);
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  lines.push(`• Faturas Vencidas (${report.overdueInvoices.length}): ${euro(report.overdueTotal)}`);
  lines.push(
    `• A Vencer nos Próximos 7 Dias (${report.dueSoonInvoices.length}): ${euro(report.dueSoonTotal)}`,
  );
  lines.push(
    `• Custos / Adjudicações Sem Fatura (${report.missingInvoices.length}): ${euro(report.missingInvoiceTotal)}`,
  );

  if (report.overdueInvoices.length) {
    lines.push('\n🔴 FATURAS VENCIDAS:');
    for (const inv of report.overdueInvoices) {
      lines.push(
        `  - [${inv.number || 'S/N'}] ${inv.supplierName} · ${inv.fairName} · ${euro(inv.amount)} (Venceu: ${fmtDate(inv.dueDate)}, há ${Math.abs(inv.daysToDue)}d)`,
      );
    }
  }
  if (report.dueSoonInvoices.length) {
    lines.push('\n🟠 A VENCER NOS PRÓXIMOS 7 DIAS:');
    for (const inv of report.dueSoonInvoices) {
      lines.push(
        `  - [${inv.number || 'S/N'}] ${inv.supplierName} · ${inv.fairName} · ${euro(inv.amount)} (Vence: ${fmtDate(inv.dueDate)}, em ${inv.daysToDue}d)`,
      );
    }
  }
  if (report.missingInvoices.length) {
    lines.push('\n📄 CUSTOS ADJUDICADOS / GASTOS SEM FATURA REGISTADA:');
    for (const c of report.missingInvoices.slice(0, 25)) {
      lines.push(
        `  - ${c.supplierName} · ${c.category || c.description || 'Custo'} (${c.fairName}) · ${euro(c.amount)} [${c.costStage || 'Gasto'}]`,
      );
    }
  }
  return lines.join('\n').trim();
}

export async function openInvoiceRadarModal(ctx, { onRefresh } = {}) {
  const { $, $$, api, records, esc, euro, fmtDate, modal, toast, getUser } = ctx;
  const canEdit = getUser?.()?.role !== 'viewer';

  const loadData = async () => {
    const [invoices, costs, fairs, suppliers, projects] = await Promise.all([
      records('invoice', { archived: 'all' }),
      records('cost', { archived: 'all' }),
      records('fair', { archived: 'all' }),
      records('supplier', { archived: 'all' }),
      records('project', { archived: 'all' }),
    ]);
    return { invoices, costs, fairs, suppliers, projects };
  };

  let data = await loadData();
  let activeTab = 'due'; // 'due' | 'missing'

  const renderContent = () => {
    const report = analyzePayablesAndMissingInvoices(data);
    const urgentList = [...report.overdueInvoices, ...report.dueSoonInvoices];

    return `
      <div class="kpis" style="margin-bottom:12px">
        <div class="kpi"><span
          style="color:#dc2626;font-weight:700">🔴 Faturas Vencidas (${report.overdueInvoices.length})</span><b
          class="${report.overdueTotal > 0 ? 'bad' : ''}">${euro(report.overdueTotal)}</b></div>
        <div class="kpi"><span style="color:#d97706;font-weight:700">🟠 A Vencer 7 Dias (${report.dueSoonInvoices.length})</span><b>${euro(report.dueSoonTotal)}</b></div>
        <div class="kpi"><span style="color:#2563eb;font-weight:700">📄 Custos Sem Fatura (${report.missingInvoices.length})</span><b>${euro(report.missingInvoiceTotal)}</b></div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <div style="display:flex;gap:6px">
          <button type="button" class="btn ${activeTab === 'due' ? 'primary' : ''}" data-ir-tab="due">⚠️ Vencimentos Urgentes (${urgentList.length})</button>
          <button type="button" class="btn ${activeTab === 'missing' ? 'primary' : ''}" data-ir-tab="missing">📄 Custos Sem Fatura (${report.missingInvoices.length})</button>
        </div>
        <button type="button" class="btn" id="irCopySummaryBtn">📋 Copiar Mapa de Pagamentos</button>
      </div>

      <div style="max-height:380px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px;background:#fff">
        ${
          activeTab === 'due'
            ? `
          <table class="table" style="margin:0;width:100%;font-size:12px">
            <thead>
              <tr>
                <th>Fatura</th>
                <th>Fornecedor</th>
                <th>Feira</th>
                <th>Vencimento</th>
                <th>Estado</th>
                <th style="text-align:right">Valor</th>
                ${canEdit ? '<th style="text-align:right">Ação Rápida</th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${
                urgentList.length
                  ? urgentList
                      .map((inv) => {
                        const isOverdue = (inv.daysToDue ?? 0) < 0;
                        const badgeText = isOverdue
                          ? `Vencida há ${Math.abs(inv.daysToDue)}d`
                          : inv.daysToDue === 0
                            ? 'Vence hoje!'
                            : `Em ${inv.daysToDue}d`;
                        return `
                  <tr>
                    <td><b>${esc(inv.number || 'Sem n.º')}</b></td>
                    <td><b>${esc(inv.supplierName)}</b></td>
                    <td>${esc(inv.fairName)}</td>
                    <td>
                      <b>${fmtDate(inv.dueDate)}</b><br>
                      <small style="color:${isOverdue ? '#dc2626' : '#d97706'};font-weight:700">${esc(badgeText)}</small>
                    </td>
                    <td><span class="tag">${esc(inv.status || 'Aguardando')}</span></td>
                    <td style="text-align:right"><b>${euro(inv.amount)}</b></td>
                    ${
                      canEdit
                        ? `<td style="text-align:right"><button type="button" class="btn primary"
                      style="padding:4px 8px;font-size:11px"
                      data-ir-pay="${esc(inv.id)}">✓ Marcar Paga</button></td>`
                        : ''
                    }
                  </tr>
                `;
                      })
                      .join('')
                  : '<tr><td colspan="7" class="empty">✓ Sem faturas vencidas ou a vencer nos próximos 7 dias.</td></tr>'
              }
            </tbody>
          </table>
        `
            : `
          <table class="table" style="margin:0;width:100%;font-size:12px">
            <thead>
              <tr>
                <th>Fornecedor</th>
                <th>Categoria / Descrição</th>
                <th>Feira / Stand</th>
                <th>Fase</th>
                <th style="text-align:right">Valor</th>
                ${canEdit ? '<th style="text-align:right">Fatura</th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${
                report.missingInvoices.length
                  ? report.missingInvoices
                      .map(
                        (c) => `
                <tr>
                  <td><b>${esc(c.supplierName)}</b></td>
                  <td><b>${esc(c.category || 'Custo')}</b>${c.description ? `<br><small class="muted">${esc(c.description)}</small>` : ''}</td>
                  <td>${esc(c.fairName)}${c.projectName ? ` · <small>${esc(c.projectName)}</small>` : ''}</td>
                  <td><span class="tag">${esc(c.costStage || 'Gasto')}</span></td>
                  <td style="text-align:right"><b>${euro(c.amount)}</b></td>
                  ${
                    canEdit
                      ? `<td style="text-align:right"><button type="button" class="btn"
                    style="padding:4px 8px;font-size:11px"
                    data-ir-create-inv="${esc(c.id)}">+ Registar N.º Fatura</button></td>`
                      : ''
                  }
                </tr>
              `,
                      )
                      .join('')
                  : '<tr><td colspan="6" class="empty">✓ Todos os custos registados já têm fatura associada.</td></tr>'
              }
            </tbody>
          </table>
        `
        }
      </div>
    `;
  };

  modal(`
    <div class="modal-head">
      <div>
        <h3>💶 Radar de Vencimentos & Faturas por Receber</h3>
        <small>Controlo imediato de faturas vencidas, pagamentos nos próximos 7 dias e adjudicações sem fatura.</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>
    <div id="invoiceRadarHost">${renderContent()}</div>
  `);

  const bindEvents = () => {
    $$('[data-ir-tab]').forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.irTab;
        $('#invoiceRadarHost').innerHTML = renderContent();
        bindEvents();
      };
    });

    const copyBtn = $('#irCopySummaryBtn');
    if (copyBtn) {
      copyBtn.onclick = async () => {
        const report = analyzePayablesAndMissingInvoices(data);
        const text = formatPayablesSummaryText(report, { euro, fmtDate });
        try {
          await navigator.clipboard.writeText(text);
          toast('Mapa de pagamentos copiado para a área de transferência!');
        } catch {
          toast('Não foi possível copiar automaticamente.');
        }
      };
    }

    $$('[data-ir-pay]').forEach((btn) => {
      btn.onclick = async () => {
        const invId = btn.dataset.irPay;
        const inv = data.invoices.find((x) => String(x.id) === String(invId));
        if (!inv) return;
        btn.disabled = true;
        await api('/records/invoice/' + encodeURIComponent(inv.id), {
          method: 'PATCH',
          json: {
            ...inv,
            status: 'Paga',
            paidAt: new Date().toISOString().slice(0, 10),
            updatedAt: new Date().toISOString(),
          },
        });
        if (inv.costId) {
          const cost = data.costs.find((c) => String(c.id) === String(inv.costId));
          if (cost && cost.costStage !== 'Gasto') {
            await api('/records/cost/' + encodeURIComponent(cost.id), {
              method: 'PATCH',
              json: {
                ...cost,
                costStage: 'Gasto',
                invoiceId: inv.id,
                invoiceNumber: inv.number || cost.invoiceNumber || '',
              },
            });
          }
        }
        toast(`Fatura ${inv.number || ''} marcada como Paga!`);
        data = await loadData();
        $('#invoiceRadarHost').innerHTML = renderContent();
        bindEvents();
        if (onRefresh) onRefresh();
      };
    });

    $$('[data-ir-create-inv]').forEach((btn) => {
      btn.onclick = async () => {
        const costId = btn.dataset.irCreateInv;
        const cost = data.costs.find((c) => String(c.id) === String(costId));
        if (!cost) return;
        const num = await askText(
          `Número da Fatura para "${cost.category || cost.description || 'Custo'}" (${euro(cost.amount)}):`,
          '',
        );
        if (num === null) return;
        const due = await askText(
          'Data de vencimento (AAAA-MM-DD):',
          new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
        );
        if (due === null) return;
        btn.disabled = true;
        const created = (
          await api('/records/invoice', {
            method: 'POST',
            json: {
              costId: cost.id,
              fairId: cost.fairId || '',
              projectId: cost.projectId || '',
              supplierId: cost.supplierId || '',
              number: num.trim() || 'S/N',
              date: new Date().toISOString().slice(0, 10),
              dueDate: (due || '').trim(),
              adjudicatedAmount: Number(cost.amount || 0),
              amount: Number(cost.amount || 0),
              status: 'Recebida',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          })
        ).item;
        await api('/records/cost/' + encodeURIComponent(cost.id), {
          method: 'PATCH',
          json: { ...cost, invoiceId: created.id, invoiceNumber: created.number || '' },
        });
        toast(`Fatura ${created.number} registada e associada ao custo!`);
        data = await loadData();
        $('#invoiceRadarHost').innerHTML = renderContent();
        bindEvents();
        if (onRefresh) onRefresh();
      };
    });
  };

  bindEvents();
}
