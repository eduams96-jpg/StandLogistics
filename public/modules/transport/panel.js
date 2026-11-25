// Painel "Transporte" de uma feira: cotações → adjudicação → camiões, na mesma vista (spec 2c §4.2).
// ctx: { $$, esc, euro, fmtDate?, api, modal, toast, fairData, openFairDetail?, redrawPage? }.
// Fechar o painel redesenha a ficha (openFairDetail) ou, fora da ficha, a página de onde veio (redrawPage).
// Os blocos redesenham-se no lugar (o quadro de adjudicação mantém-se enquanto o e-mail é aberto).
import { localDay } from '../fair-status/text.js';
import { buildFreightQuotesModel } from './quotes.js';
import { fairTransport } from './fair-transport.js';
import { awardQuote } from './award.js';
import { renderAdjudicationEditor } from './adjudication-editor.js';
import { openQuoteEditor, openExtraCostsEditor } from './quote-form.js';
import { syncTransportRemoval } from '../capa-tasks.js';

const STEPS = [
  ['cotacoes', '1 · Cotações'],
  ['adjudicacao', '2 · Adjudicação'],
  ['camioes', '3 · Camiões'],
];
const LEG = { ida: '↗ Ida', volta: '↙ Volta' };
const STATUS_CLS = {
  adjudicada: 'tp-status-adjudicada',
  adjudicado: 'tp-status-adjudicada',
  recebida: 'tp-status-recebida',
  recebido: 'tp-status-recebida',
  recusada: 'tp-status-recusada',
  recusado: 'tp-status-recusada',
  expirada: 'tp-status-expirada',
  expirado: 'tp-status-expirada',
};
const same = (a, b) => String(a) === String(b);

function stepsHtml(passo) {
  const head = (s, label) => {
    const focus = s === passo ? ' autofocus' : '';
    const add =
      s === 'cotacoes'
        ? '<button type="button" class="btn primary compact" id="addQuoteBtn">+ Cotação</button>'
        : '';
    return `<div class="tp-step-head"><h4 tabindex="-1"${focus}>${label}</h4>${add}</div>`;
  };
  const nav = STEPS.map(
    ([s, l]) => `<button type="button" class="tp-nav-btn" data-panel-goto="${s}">${l}</button>`,
  );
  const blocks = STEPS.map(
    ([s, l]) =>
      `<section class="tp-step" data-panel-step="${s}">${head(s, l)}<div data-panel-body="${s}"></div></section>`,
  );
  return `<nav class="tp-nav">${nav.join('')}</nav>${blocks.join('')}`;
}

function quoteRow(q, { esc, euro, fmtDate, minPrice, bestQuoteId, picked }) {
  const awarded = q.status === 'Adjudicada';
  const id = esc(q.id);
  const isBest = bestQuoteId ? same(q.id, bestQuoteId) : q.priceTotal > 0 && q.priceTotal === minPrice;
  const best = isBest ? ' <span class="tag ok">Melhor</span>' : '';
  const perLdm = q.pricePerLdm ? `<br><small class="tp-muted">${euro(q.pricePerLdm)}/LDM</small>` : '';
  const extra =
    q.actualExtraCosts > 0 ? `<br><small class="tp-bad">+${euro(q.actualExtraCosts)} extra</small>` : '';
  const phone = q.contactPhone
    ? `<br><small><a href="tel:${esc(q.contactPhone)}">📞 ${esc(q.contactPhone)}</a></small>`
    : '';
  const ldm = q.ldm && !String(q.vehicleType).includes(String(q.ldm)) ? ` · 📐 ${q.ldm} LDM` : '';
  const legs = q.pernas.map((l) => LEG[l]).join(' + ');
  const pick = awarded
    ? `<button type="button" class="btn compact" data-quote-pick="${id}">✉️ Quadro</button>` +
      `<button type="button" class="btn compact" data-extra-costs="${id}" title="Registar desvios reais">€ Desvios</button>`
    : `<button type="button" class="btn compact primary" data-quote-pick="${id}">✓ Escolher</button>`;
  const cls = [awarded ? 'tp-awarded' : '', same(q.id, picked) ? 'tp-picked' : ''].filter(Boolean).join(' ');
  const stKey = String(q.status || '')
    .trim()
    .toLowerCase();
  const stCls = STATUS_CLS[stKey] || (awarded ? 'tp-status-adjudicada' : '');
  return (
    `<tr${cls ? ` class="${cls}"` : ''}><td><b>${esc(q.carrier)}</b>${phone}</td>` +
    `<td>${esc(q.vehicleType)}${ldm}<br><small class="tp-muted">${legs}</small></td>` +
    `<td>${q.exportPrice ? euro(q.exportPrice) : '—'}</td>` +
    `<td>${q.voltaIncluida ? 'incluída' : q.importPrice ? euro(q.importPrice) : '—'}</td>` +
    `<td>${q.surchargePct ? `${q.surchargePct}%` : '—'}</td>` +
    `<td><b>${euro(q.priceTotal)}</b>${best}${perLdm}${extra}</td>` +
    `<td>${q.validUntil ? esc(fmtDate(q.validUntil)) : '—'}</td>` +
    `<td><span class="tag ${stCls}">${esc(q.status)}</span></td>` +
    `<td><div class="tp-actions">${pick}` +
    `<button type="button" class="icon-btn" data-edit-quote="${id}" title="Editar">✎</button>` +
    `<button type="button" class="icon-btn danger" data-del-quote="${id}" title="Eliminar">×</button></div></td></tr>`
  );
}

function quotesHtml(model, v) {
  const { euro } = v;
  const budget = model.transportBudget;
  const over = model.awardedCost - budget;
  const vsBudget =
    budget > 0 && model.awardedCost > 0
      ? over > 0
        ? ` · <span class="tp-bad">⚠ desvio +${euro(over)}</span>`
        : ` · <span class="tp-good">✓ dentro do teto</span>`
      : '';
  const summary =
    `<p class="tp-summary">${model.totalQuotes} ${model.totalQuotes === 1 ? 'proposta' : 'propostas'}` +
    `${model.minPrice > 0 ? ` · melhor ${euro(model.minPrice)}` : ''}` +
    `${budget > 0 ? ` · orçamento ${euro(budget)}` : ''}${vsBudget}</p>`;
  if (!model.quotes.length)
    return `${summary}<div class="empty">Sem cotações. Usa "+ Cotação" para comparar propostas.</div>`;
  const head = [
    'Transportadora',
    'Veículo',
    'Exportação',
    'Importação',
    'Sobretaxa',
    'Total',
    'Validade',
    'Estado',
    '',
  ]
    .map((h) => `<th>${h}</th>`)
    .join('');
  const rows = model.quotes
    .map((q) => quoteRow(q, { ...v, minPrice: model.minPrice, bestQuoteId: model.bestQuoteId }))
    .join('');
  return `${summary}<div class="tp-table-wrap"><table class="tp-quotes"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function truckRowHtml(p, esc) {
  const a = p.adjudicacao;
  if (!a)
    return `<div class="tp-truck-pending"><b>${LEG[p.perna]}</b> <small class="tp-muted">por adjudicar: escolhe uma cotação.</small></div>`;
  const c = p.camioes.find((x) => same(x.id, a.truckId)) || p.camioes[0];
  const more =
    p.camioes.length > 1 ? ` <small class="tp-muted">+${p.camioes.length - 1} na ficha</small>` : '';
  const input = (name, label, value, type = 'text', ph = '') =>
    `<label>${label}<input type="${type}" name="${name}" value="${esc(value || '')}"${ph ? ` placeholder="${ph}"` : ''}></label>`;
  return (
    `<div class="tp-truck" data-panel-truck="${p.perna}" data-truck-id="${c ? esc(c.id) : ''}">` +
    `<div class="tp-truck-head"><b>${LEG[p.perna]}</b> · ${esc(a.transportadora || '—')}${a.incluida ? ' (incluída)' : ''}${more}</div>` +
    input('matricula', 'Matrícula', c?.matricula, 'text', 'Ex: 00-AA-00') +
    input('motorista', 'Motorista', c?.motorista) +
    input('data', 'Data', c?.data || p.data, 'date') +
    input('hora', 'Hora', c?.hora, 'time') +
    `<button type="button" class="btn primary compact" data-panel-truck-save="${p.perna}">Gravar</button></div>`
  );
}

// Ao fechar o painel a ficha é redesenhada: a lista "O que falta" continua aberta se estava (a ficha não encolhe).
async function redrawFair(openFairDetail, fid) {
  const wasOpen = !!document.querySelector('#fairStatusPanel details.fs-all')?.open;
  await openFairDetail(fid);
  const all = document.querySelector('#fairStatusPanel details.fs-all');
  if (wasOpen && all) all.open = true;
}

export async function openTransportPanel(fid, ctx, { passo = 'cotacoes', quoteId = '' } = {}) {
  const { esc, euro, api, modal, toast, fairData, openFairDetail } = ctx;
  const fmtDate = ctx.fmtDate || ((x) => x);
  let d = await fairData(fid);
  const fair = d.fair || {};
  let picked = quoteId || '';
  let model;
  let transport;
  const suppliers = (d.suppliers || []).filter((s) => !s.archived);
  const transportSuppliers = suppliers.filter((s) =>
    (s.categories || []).some((c) => /transp|frete|cami|log/i.test(String(c))),
  );
  const supplierNames = [
    ...new Set([...transportSuppliers, ...suppliers].map((s) => s.name).filter(Boolean)),
  ];
  const step = STEPS.some(([s]) => s === passo) ? passo : 'cotacoes';

  modal(
    `<div class="modal-head"><div><h3>🚚 Transporte · ${esc(fair.name || 'Feira')}</h3>` +
      `<small>Cotações → adjudicação → camiões, por perna</small></div><button class="btn" data-close>Fechar</button></div>` +
      `<div class="tp-panel">${stepsHtml(step)}</div>`,
    { onClose: openFairDetail ? () => redrawFair(openFairDetail, fid) : ctx.redrawPage },
  );
  const box = document.getElementById('modalContainer');
  const body = (s) => box.querySelector(`[data-panel-body="${s}"]`);
  const clean = () => delete box.dataset.dirty;
  const findQuote = (id) => model.quotes.find((q) => same(q.id, id));
  const scrollTo = (s) => {
    const h = box.querySelector(`[data-panel-step="${s}"] h4`);
    h?.scrollIntoView({ block: 'start' });
    h?.focus({ preventScroll: true });
  };
  const emailOf = (q) => {
    if (!q) return '';
    if (q.contactEmail) return q.contactEmail;
    const sup = suppliers.find((s) => (q.supplierId && same(s.id, q.supplierId)) || s.name === q.carrier);
    return sup?.email || sup?.contacts?.find((c) => c?.email)?.email || '';
  };

  const compute = () => {
    model = buildFreightQuotesModel({
      transportDocs: d.fair_transport_doc || [],
      fair,
      budget: d.budget || [],
    });
    transport = fairTransport({ ...d, fair }, { today: localDay() });
  };
  const renderQuotes = () => (body('cotacoes').innerHTML = quotesHtml(model, { esc, euro, fmtDate, picked }));
  const renderTrucks = () => {
    const legs = ['ida', 'volta'].filter((l) => transport.pernas[l].aplicavel);
    const rows = legs.map((l) => truckRowHtml(transport.pernas[l], esc)).join('');
    body('camioes').innerHTML = rows || '<div class="empty">Sem pernas de transporte.</div>';
  };
  const reload = async () => {
    d = await fairData(fid);
    Object.assign(fair, d.fair || {});
    compute();
    renderQuotes();
    renderTrucks();
  };

  const award = async (q) => {
    await awardQuote({
      fairId: fid,
      fair,
      quoteId: q.id,
      quotes: d.fair_transport_doc || [],
      trucks: d.truck || [],
      costs: d.cost || [],
      api,
    });
    toast(`Transporte adjudicado a ${q.carrier} e lançado nos Custos`);
    clean();
    await reload();
    renderAdj();
  };
  const renderAdj = () => {
    const q = picked ? findQuote(picked) : null;
    const awarded = model.quotes.find((x) => x.status === 'Adjudicada');
    const note = q
      ? q.status === 'Adjudicada'
        ? `Cotação adjudicada: <b>${esc(q.carrier)}</b>.`
        : `Cotação escolhida: <b>${esc(q.carrier)}</b>. Confirma os valores e as datas antes de adjudicar.`
      : awarded
        ? `Adjudicado a <b>${esc(awarded.carrier)}</b>. Confirma o quadro; o e-mail atualiza-se sozinho.`
        : 'Escolhe uma cotação (✓ Escolher) para preencher o quadro e adjudicar.';
    const host = body('adjudicacao');
    host.innerHTML = `<p class="tp-note">${note}</p><div data-panel-adj></div>`;
    const k = 1 + (Number(q?.surchargePct) || 0) / 100;
    const r2 = (v) => Math.round(v * k * 100) / 100;
    renderAdjudicationEditor(host.querySelector('[data-panel-adj]'), {
      fair,
      quotes: d.fair_transport_doc || [],
      quote: q ? { ...q, exportPrice: r2(q.exportPrice), importPrice: r2(q.importPrice) } : null,
      to: emailOf(q || awarded),
      onConfirm: q && q.status !== 'Adjudicada' ? () => award(q) : null,
      ctx,
    });
  };

  const saveTruck = async (leg, row) => {
    const a = transport.pernas[leg].adjudicacao;
    if (!a || !row) return;
    const raw = (d.truck || []).find((t) => row.dataset.truckId && same(t.id, row.dataset.truckId));
    const val = (n) => row.querySelector(`[name="${n}"]`).value.trim();
    const fields = {
      leg,
      plate: val('matricula'),
      driver: val('motorista'),
      date: val('data'),
      time: val('hora'),
    };
    fields.status = 'Adjudicado';
    // Adjudicação por cotação liga o camião a ela; por camião, larga qualquer ligação antiga.
    fields.quoteId = a.via === 'cotacao' ? a.quoteId : '';
    try {
      if (raw)
        await api('/records/truck/' + encodeURIComponent(raw.id), {
          method: 'PATCH',
          json: { ...raw, ...fields, company: raw.company || a.transportadora },
        });
      else {
        const supplierId = (a.quoteId && findQuote(a.quoteId)?.supplierId) || '';
        await api('/records/truck', {
          method: 'POST',
          json: { fairId: fid, ...fields, company: a.transportadora, supplierId },
        });
      }
      toast('Camião gravado');
      clean();
      await reload();
    } catch (e) {
      toast('Não foi possível gravar o camião: ' + (e?.message || e));
    }
  };

  const reopen = () => openTransportPanel(fid, ctx, { passo: 'cotacoes' });
  const editorEnv = () => ({ ctx, fid, fair, supplierNames, onBack: reopen, onSaved: reopen });
  const raw = (id) => (d.fair_transport_doc || []).find((x) => same(x.id, id));

  box.querySelector('#addQuoteBtn').onclick = () => openQuoteEditor(editorEnv());
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || !box.contains(b)) return;
    const ds = b.dataset;
    if (ds.panelGoto) return scrollTo(ds.panelGoto);
    if (ds.panelTruckSave) return saveTruck(ds.panelTruckSave, b.closest('[data-panel-truck]'));
    if (ds.quotePick) {
      picked = ds.quotePick;
      renderQuotes();
      renderAdj();
      return scrollTo('adjudicacao');
    }
    const q = findQuote(ds.editQuote || ds.extraCosts || ds.delQuote || '');
    if (!q) return;
    if (ds.editQuote) return openQuoteEditor({ ...editorEnv(), quote: q });
    if (ds.extraCosts) return openExtraCostsEditor({ ...editorEnv(), quote: q, raw: raw(q.id) });
    const awardedQuote = q.status === 'Adjudicada';
    const ask = awardedQuote
      ? 'Eliminar esta cotação adjudicada? O custo dela em Custos também é eliminado e os camiões ligados deixam de estar adjudicados.'
      : 'Eliminar esta cotação?';
    if (!confirm(ask)) return;
    try {
      if (awardedQuote) {
        const rec = (kind, id) => '/records/' + kind + '/' + encodeURIComponent(id);
        const costs = (d.cost || []).filter(
          (c) => c.linkedEntityType === 'freight_quote' && same(c.linkedEntityId, q.id),
        );
        for (const c of costs) await api(rec('cost', c.id), { method: 'DELETE' });
        const trucks = (d.truck || []).filter((t) => t.quoteId != null && same(t.quoteId, q.id));
        for (const t of trucks)
          await api(rec('truck', t.id), {
            method: 'PATCH',
            json: { ...t, quoteId: '', status: 'Em Cotação' },
          });
      }
      await api('/records/fair_transport_doc/' + encodeURIComponent(q.id), { method: 'DELETE' });
      if (awardedQuote) await syncTransportRemoval({ fairId: fid, api }).catch(() => {});
      toast('Cotação eliminada');
      const wasPicked = same(q.id, picked);
      if (wasPicked) picked = '';
      await reload();
      if (wasPicked) renderAdj();
    } catch (e) {
      toast('Erro ao eliminar a cotação: ' + (e?.message || e));
    }
  });

  compute();
  renderQuotes();
  renderAdj();
  renderTrucks();
  scrollTo(step);
}
