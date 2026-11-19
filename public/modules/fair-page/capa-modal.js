import { QI_CAPA_GROUPS, buildUnifiedCapaModel } from './capa-model.js';
import { openProcessDeliverySheet } from './proposals.js';
import { exportFairCapaAndCostsCsv, openFairCapaAndCostsPrint } from '../money/export.js';

// Modal Interativo de Ponto de Situação & Capa Operacional da Feira (Unificado com Tarefas/Requisitos e Alertas)
export async function openFairCapaModal(fairId, fairDataFn, ctx) {
  const { $, $$, esc, api, modal, toast, openFairDetail } = ctx;
  let d = await fairDataFn(fairId);
  let fair = d.fair || {};

  const refreshData = async () => {
    d = await fairDataFn(fairId);
    fair = d.fair || {};
  };

  const triggerAlertsSync = () => {
    api('/automations/evaluate', { method: 'POST' }).catch(() => {});
  };

  const renderModal = () => {
    const items = buildUnifiedCapaModel(fair, d.task || [], d.requirement || []);
    const activeItems = items.filter((x) => x.state !== 'Não aplicável');
    const completedCount = activeItems.filter((x) => x.state === 'Concluído').length;
    const groups = [...new Set([...QI_CAPA_GROUPS, ...items.map((x) => x.group)])];

    modal(
      `<div class="modal-head ux-modal-head-dark">
      <div>
        <h3 class="ux-modal-title-dark">📋 Capa da Feira · Requisitos & Tarefas Operacionais</h3>
        <small class="ux-modal-sub-dark">${esc(fair.name || 'Feira')} ` +
        `· ${completedCount}/${activeItems.length} concluídos · Alíneas com Data Limite ` +
        `sincronizam com 🔔 Alertas e ⚡ Hoje</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>

    <div class="qcp-bg-p12-18-bb-flex">
      <div class="qcp-flex-gap8-aicenter-wrap">
        <button type="button" class="btn primary" id="qiAddCapaItemBtn">+ Adicionar Alínea / Ponto</button>
      </div>
      <div class="ux-btn-row-wrap">
        <button type="button" class="btn" id="qiPrintCapaBtn">🖨️ Imprimir Capa</button>
        <button type="button" class="btn" id="qiExportCapaCsvBtn">📊 Exportar Excel (.csv)</button>
        <button type="button" class="btn" id="qiDeliverySheetBtn">📝 Folha de Entrega Processo</button>
      </div>
    </div>

    <div id="qiNewItemBar" class="hidden qcp-bg-p12-18-bb">
      <form id="qiNewItemForm" class="qcp-grid-gtc-gap8-aiend">
        <label class="qcp-fs11-b700">Grupo<select id="qiNewGroup" class="qcp-p7-bd-r">${QI_CAPA_GROUPS.map(
          (g) => `<option value="${esc(g)}">${esc(g)}</option>`,
        ).join('')}</select></label>
        <label class="qcp-fs11-b700">Alínea / Ponto Operacional<input id="qiNewTitle" placeholder="Ex: Encomendar alcatifa ` +
        `vermelha..." required class="qcp-p7-bd-r"></label>
        <label class="qcp-fs11-b700">Trata<select id="qiNewHandledBy" class="qcp-p7-bd-r">` +
        `<option value="Nós">Nós (QI)</option><option value="Cliente">Cliente</option></select></label>
        <label class="qcp-fs11-b700">Data Limite<input id="qiNewDue" type="date" class="qcp-p7-bd-r"></label>
        <label class="qcp-fs11-b700">Notas<input id="qiNewNotes" placeholder="Observações..." class="qcp-p7-bd-r"></label>
        <button class="btn primary qcp-h34">Guardar</button>
        <button type="button" class="btn qcp-h34" id="qiCancelNewItem">Cancelar</button>
      </form>
    </div>

    <div class="qcp-p14-18-maxh-scroll-grid">
      ${groups
        .map((group) => {
          const groupItems = items.filter((x) => x.group === group);
          if (!groupItems.length) return '';
          return `
        <div class="qcp-bg-bd-r-p12-14">
          <div class="ux-toolbar">
            <b class="qcp-fs12-tt-c-ls">${esc(group)} (${
              groupItems.filter((x) => x.state === 'Concluído').length
            }/${groupItems.length})</b>
          </div>
          <div class="qcp-grid-gap6">
            <div class="qcp-grid-gtc-gap8-fs10p5">
              <span>Estado</span>
              <span>Alínea / Descrição (editável)</span>
              <span>Quem Trata</span>
              <span>Data Limite</span>
              <span>Notas</span>
              <span></span>
            </div>
            ${groupItems
              .map((item) => {
                const isDone = item.state === 'Concluído';
                const isNa = item.state === 'Não aplicável';
                return (
                  `
              <div class="qi-capa-row" data-capa-key="${esc(item.key)}" style="display:grid;grid-template-columns:130px minmax(180px,1.5fr) 115px ` +
                  `132px minmax(140px,1fr) 32px;gap:8px;align-items:center;background:${
                    isDone ? '#f0fdf4' : isNa ? '#f8fafc' : '#fff'
                  };border:1px solid ${isDone ? '#bbf7d0' : '#e2e8f0'};padding:6px 8px;border-radius:7px;opacity:${isNa ? '0.65' : '1'}">
                <select data-capa-field="state" style="padding:5px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;font-weight:700;color:${
                  isDone ? '#166534' : item.state === 'Em curso' ? '#1d4ed8' : isNa ? '#64748b' : '#b45309'
                };background:#fff">
                  ${[
                    ['Por fazer', '⏳ Pendente'],
                    ['Em curso', '🔄 Pedido / Curso'],
                    ['Concluído', '✓ OK / Concluído'],
                    ['Não aplicável', '— N/A'],
                  ]
                    .map(
                      ([val, lbl]) =>
                        `<option value="${val}" ${item.state === val || (val === 'Por fazer' && item.state === 'Por tratar') ? 'selected' : ''}>${lbl}</option>`,
                    )
                    .join('')}
                </select>
                <input data-capa-field="label" ` +
                  `value="${esc(item.label)}" style="padding:5px 8px;border:1px solid ` +
                  `transparent;border-radius:6px;font-size:12.5px;font-weight:600;color:#0f172a;background:transparent;${
                    isDone ? 'text-decoration:line-through;color:#64748b' : ''
                  }" title="Clica para editar o texto da alínea">
                <select data-capa-field="handledBy" class="qcp-p5-6-bd-r-fs12">
                  <option value="Nós" ${item.handledBy !== 'Cliente' ? 'selected' : ''}>🏢 Nós (QI)</option>
                  <option value="Cliente" ${item.handledBy === 'Cliente' ? 'selected' : ''}>👤 Cliente</option>
                </select>
                <input type="date" data-capa-field="due" ` +
                  `value="${esc(item.due || '')}" class="qcp-p5-6-bd-r-fs12" title="Data limite (gera alerta automático)">
                <input data-capa-field="notes" ` +
                  `value="${esc(item.notes || '')}" placeholder="Notas..." class="qcp-p5-8-bd-r-fs12">
                <button type="button" class="icon-btn danger" data-capa-del="${esc(item.key)}" title="Remover esta alínea da feira">×</button>
              </div>`
                );
              })
              .join('')}
          </div>
        </div>`;
        })
        .join('')}
    </div>`,
    );

    const modalBox = $('#modal .modal-box');
    if (modalBox) modalBox.style.width = 'min(1120px, 96vw)';

    if ($('#qiAddCapaItemBtn')) {
      $('#qiAddCapaItemBtn').onclick = () => {
        $('#qiNewItemBar')?.classList.toggle('hidden');
        $('#qiNewTitle')?.focus();
      };
    }
    if ($('#qiCancelNewItem')) {
      $('#qiCancelNewItem').onclick = () => $('#qiNewItemBar')?.classList.add('hidden');
    }
    if ($('#qiNewItemForm')) {
      $('#qiNewItemForm').onsubmit = async (e) => {
        e.preventDefault();
        const title = $('#qiNewTitle').value.trim();
        if (!title) return;
        await api('/records/task', {
          method: 'POST',
          json: {
            fairId,
            group: $('#qiNewGroup').value,
            title,
            state: 'Por fazer',
            handledBy: $('#qiNewHandledBy').value,
            due: $('#qiNewDue').value,
            notes: $('#qiNewNotes').value.trim(),
          },
        });
        triggerAlertsSync();
        await refreshData();
        toast('Alínea adicionada à Capa da Feira');
        renderModal();
        if (openFairDetail) openFairDetail(fairId);
      };
    }

    $('#qiPrintCapaBtn').onclick = () =>
      openFairCapaAndCostsPrint(fair, items, d, toast, { showCosts: false });
    $('#qiExportCapaCsvBtn').onclick = () => exportFairCapaAndCostsCsv(fair, items, d, toast);
    if ($('#qiAdjudicationEmailBtn'))
      $('#qiAdjudicationEmailBtn').onclick = async () => {
        const m = await import('../transport/adjudication-editor.js');
        m.openAdjudicationEmailModal(fair, d.truck || [], ctx);
      };
    $('#qiDeliverySheetBtn').onclick = () =>
      openProcessDeliverySheet({ fair, team: d.fair_team || [], workers: d.workers || [] }, ctx);

    const saveItemRow = async (rowEl) => {
      const key = rowEl.dataset.capaKey;
      const item = items.find((x) => x.key === key);
      if (!item) return;
      const state = rowEl.querySelector('[data-capa-field="state"]')?.value || 'Por fazer';
      const title = rowEl.querySelector('[data-capa-field="label"]')?.value?.trim() || item.label;
      const handledBy = rowEl.querySelector('[data-capa-field="handledBy"]')?.value || 'Nós';
      const due = rowEl.querySelector('[data-capa-field="due"]')?.value || '';
      const notes = rowEl.querySelector('[data-capa-field="notes"]')?.value?.trim() || '';

      const payload = {
        fairId,
        group: item.group,
        title,
        state,
        handledBy,
        due,
        notes,
        qiCapaId: item.qiCapaId || '',
        completedAt: state === 'Concluído' ? new Date().toISOString() : '',
      };

      if (item.recordId) {
        await api(`/records/${item.recordType}/${encodeURIComponent(item.recordId)}`, {
          method: 'PATCH',
          json: payload,
        });
      } else {
        await api('/records/task', { method: 'POST', json: payload });
      }
      triggerAlertsSync();
      await refreshData();
      renderModal();
      if (openFairDetail) openFairDetail(fairId);
    };

    $$('.qi-capa-row').forEach((rowEl) => {
      rowEl.querySelectorAll('select, input').forEach((inp) => {
        inp.onchange = () => saveItemRow(rowEl);
      });
    });

    $$('[data-capa-del]').forEach((btn) => {
      btn.onclick = async () => {
        const key = btn.dataset.capaDel;
        const item = items.find((x) => x.key === key);
        if (!item || !confirm(`Remover a alínea "${item.label}" desta feira?`)) return;
        if (item.recordId) {
          await api(`/records/${item.recordType}/${encodeURIComponent(item.recordId)}`, { method: 'DELETE' });
        }
        if (item.qiCapaId) {
          const removedCapaIds = [...new Set([...(fair.removedCapaIds || []), item.qiCapaId])];
          await api('/records/fair/' + encodeURIComponent(fairId), {
            method: 'PATCH',
            json: { ...fair, removedCapaIds },
          });
        }
        triggerAlertsSync();
        await refreshData();
        toast('Alínea removida da Capa');
        renderModal();
        if (openFairDetail) openFairDetail(fairId);
      };
    });
  };

  renderModal();
}
