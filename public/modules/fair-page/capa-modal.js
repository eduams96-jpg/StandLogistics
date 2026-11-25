import { QI_CAPA_GROUPS, buildUnifiedCapaModel } from './capa-model.js';
import { syncStalePlateReminders } from '../capa-tasks.js';
import { openProcessDeliverySheet } from './proposals.js';
import { exportFairCapaAndCostsCsv, openFairCapaAndCostsPrint } from '../money/export.js';

const HANDLERS_KEY = 'slCapaHandlers';
const NOTE_COLORS = [
  ['', '⚪', 'Sem cor'],
  ['amber', '🟡', 'Amarelo'],
  ['red', '🔴', 'Vermelho'],
  ['green', '🟢', 'Verde'],
  ['blue', '🔵', 'Azul'],
  ['purple', '🟣', 'Roxo'],
];
const readCustomHandlers = () => {
  try {
    const list = JSON.parse(localStorage.getItem(HANDLERS_KEY) || '[]');
    return Array.isArray(list) ? list.map((x) => String(x || '').trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
};
const saveCustomHandler = (name) => {
  const clean = String(name || '').trim();
  if (!clean || clean === 'Nós' || clean === 'Cliente') return clean;
  try {
    const cur = readCustomHandlers();
    if (!cur.includes(clean)) localStorage.setItem(HANDLERS_KEY, JSON.stringify([...cur, clean]));
  } catch {}
  return clean;
};

// Modal Interativo de Ponto de Situação & Capa Operacional da Feira (Unificado com Tarefas/Requisitos e Alertas)
export async function openFairCapaModal(fairId, fairDataFn, ctx) {
  const { $, $$, esc, api, modal, toast, openFairDetail } = ctx;
  let d = await fairDataFn(fairId);
  let fair = d.fair || {};
  let pendingCustomTarget = null;
  await syncStalePlateReminders({ fairId, fair, tasks: d.task || [], api }).catch(() => {});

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
    const handlers = [
      ...new Set([
        'Nós',
        'Cliente',
        ...readCustomHandlers(),
        ...items.map((x) => x.handledBy).filter(Boolean),
      ]),
    ];
    const handlerLabel = (h) => (h === 'Nós' ? '🏢 Nós (QI)' : h === 'Cliente' ? '👤 Cliente' : `👥 ${h}`);
    const handlerOptions = (sel) =>
      handlers
        .map(
          (h) => `<option value="${esc(h)}" ${h === sel ? 'selected' : ''}>${esc(handlerLabel(h))}</option>`,
        )
        .join('') + '<option value="__custom__">+ Outro...</option>';
    const colorOptions = (sel) =>
      NOTE_COLORS.map(
        ([v, dot, lbl]) =>
          `<option value="${v}" title="${lbl}" ${v === (sel || '') ? 'selected' : ''}>${dot} ${lbl}</option>`,
      ).join('');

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

    <div id="qiCustomHandlerBar" class="hidden qcp-custom-bar">
      <label class="qcp-fs11-b700" for="qiCustomHandlerInput">Nova pessoa / entidade para "Quem Trata":</label>
      <input id="qiCustomHandlerInput" type="text" placeholder="Ex: Carlos Silva / Parceiro Local">
      <button type="button" class="btn primary compact" id="qiCustomHandlerSaveBtn">✓ Adicionar</button>
      <button type="button" class="btn compact" id="qiCustomHandlerCancelBtn">Cancelar</button>
    </div>

    <div id="qiNewItemBar" class="hidden qcp-bg-p12-18-bb">
      <form id="qiNewItemForm" class="qcp-grid-gtc-gap8-aiend">
        <label class="qcp-fs11-b700">Grupo<select id="qiNewGroup" class="qcp-p7-bd-r">${QI_CAPA_GROUPS.map(
          (g) => `<option value="${esc(g)}">${esc(g)}</option>`,
        ).join('')}</select></label>
        <label class="qcp-fs11-b700">Alínea / Ponto Operacional
          <input id="qiNewTitle" placeholder="Ex: Encomendar alcatifa..." required class="qcp-p7-bd-r">
        </label>
        <label class="qcp-fs11-b700">Trata
          <select id="qiNewHandledBy" class="qcp-p7-bd-r">${handlerOptions('Nós')}</select>
        </label>
        <label class="qcp-fs11-b700">Data Limite
          <input id="qiNewDue" type="date" class="qcp-p7-bd-r">
        </label>
        <label class="qcp-fs11-b700">Notas e Cor
          <span class="qcp-new-note-row">
            <input id="qiNewNotes" placeholder="Observações..." class="qcp-p7-bd-r">
            <select id="qiNewNoteColor" class="qcp-color-sel" title="Cor da nota">${colorOptions('')}</select>
          </span>
        </label>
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
                const rowCls = isDone ? ' is-done' : isNa ? ' is-na' : '';
                const stCls = isDone
                  ? ' st-done'
                  : item.state === 'Em curso'
                    ? ' st-prog'
                    : isNa
                      ? ' st-na'
                      : '';
                const noteCls = item.noteColor ? ` qcp-note-${esc(item.noteColor)}` : '';
                return `
              <div class="qi-capa-row${rowCls}" data-capa-key="${esc(item.key)}">
                <select data-capa-field="state" class="qcp-state-sel${stCls}">
                  ${[
                    ['Por fazer', '⏳ Pendente'],
                    ['Em curso', '🔄 Pedido / Curso'],
                    ['Concluído', '✓ OK / Concluído'],
                    ['Não aplicável', '— N/A'],
                  ]
                    .map(
                      ([val, lbl]) =>
                        `<option value="${val}" ${
                          item.state === val || (val === 'Por fazer' && item.state === 'Por tratar')
                            ? 'selected'
                            : ''
                        }>${lbl}</option>`,
                    )
                    .join('')}
                </select>
                <input data-capa-field="label" value="${esc(item.label)}" class="qcp-row-label"
                  title="Clica para editar o texto da alínea">
                <select data-capa-field="handledBy" class="qcp-p5-6-bd-r-fs12">${handlerOptions(
                  item.handledBy || 'Nós',
                )}</select>
                <input type="date" data-capa-field="due" value="${esc(item.due || '')}"
                  class="qcp-p5-6-bd-r-fs12" title="Data limite (gera alerta automático)">
                <div class="qcp-note-cell${noteCls}">
                  <input data-capa-field="notes" value="${esc(item.notes || '')}" placeholder="Notas..."
                    class="qcp-p5-8-bd-r-fs12">
                  <select data-capa-field="noteColor" class="qcp-color-sel" aria-label="Cor da nota"
                    title="Cor da nota">${colorOptions(item.noteColor || '')}</select>
                </div>
                <button type="button" class="icon-btn danger" data-capa-del="${esc(item.key)}"
                  title="Remover esta alínea da feira">×</button>
              </div>`;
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

    const saveItemRow = async (rowEl, overrideHandledBy = '') => {
      const key = rowEl.dataset.capaKey;
      const item = items.find((x) => x.key === key);
      if (!item) return;
      const state = rowEl.querySelector('[data-capa-field="state"]')?.value || 'Por fazer';
      const title = rowEl.querySelector('[data-capa-field="label"]')?.value?.trim() || item.label;
      const rawWho =
        overrideHandledBy || rowEl.querySelector('[data-capa-field="handledBy"]')?.value || 'Nós';
      const handledBy = rawWho === '__custom__' ? item.handledBy || 'Nós' : rawWho;
      const due = rowEl.querySelector('[data-capa-field="due"]')?.value || '';
      const dueManuallyEdited = due !== (item.due || '') ? true : !!item.dueManuallyEdited;
      const notes = rowEl.querySelector('[data-capa-field="notes"]')?.value?.trim() || '';
      const noteColor = rowEl.querySelector('[data-capa-field="noteColor"]')?.value || '';

      const payload = {
        fairId,
        group: item.group,
        title,
        state,
        handledBy,
        due,
        dueManuallyEdited,
        notes,
        noteColor,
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

    const openCustomHandlerBar = (target) => {
      pendingCustomTarget = target;
      const bar = $('#qiCustomHandlerBar');
      const inp = $('#qiCustomHandlerInput');
      if (!bar || !inp) return;
      bar.classList.remove('hidden');
      inp.value = '';
      inp.focus();
    };
    const closeCustomHandlerBar = () => {
      pendingCustomTarget = null;
      $('#qiCustomHandlerBar')?.classList.add('hidden');
    };
    if ($('#qiCustomHandlerCancelBtn')) {
      $('#qiCustomHandlerCancelBtn').onclick = () => {
        if (pendingCustomTarget?.type === 'new' && $('#qiNewHandledBy')) $('#qiNewHandledBy').value = 'Nós';
        else if (pendingCustomTarget?.rowEl) {
          const item = items.find((x) => x.key === pendingCustomTarget.rowEl.dataset.capaKey);
          const sel = pendingCustomTarget.rowEl.querySelector('[data-capa-field="handledBy"]');
          if (sel) sel.value = item?.handledBy || 'Nós';
        }
        closeCustomHandlerBar();
      };
    }
    if ($('#qiCustomHandlerSaveBtn')) {
      $('#qiCustomHandlerSaveBtn').onclick = async () => {
        const name = saveCustomHandler($('#qiCustomHandlerInput')?.value || '');
        if (!name) return toast('Indica o nome da pessoa ou entidade.');
        const target = pendingCustomTarget;
        closeCustomHandlerBar();
        if (target?.type === 'row' && target.rowEl) {
          await saveItemRow(target.rowEl, name);
          toast(`"${name}" adicionado a Quem Trata`);
          return;
        }
        if (target?.type === 'new') {
          const sel = $('#qiNewHandledBy');
          if (sel) {
            const opt = document.createElement('option');
            opt.value = name;
            opt.textContent = `👥 ${name}`;
            sel.insertBefore(opt, sel.lastElementChild);
            sel.value = name;
          }
          toast(`"${name}" adicionado a Quem Trata`);
        }
      };
    }

    if ($('#qiNewHandledBy')) {
      $('#qiNewHandledBy').onchange = () => {
        if ($('#qiNewHandledBy').value === '__custom__') openCustomHandlerBar({ type: 'new' });
      };
    }

    if ($('#qiNewItemForm')) {
      $('#qiNewItemForm').onsubmit = async (e) => {
        e.preventDefault();
        const title = $('#qiNewTitle').value.trim();
        if (!title) return;
        const rawWho = $('#qiNewHandledBy').value;
        const handledBy = rawWho === '__custom__' ? 'Nós' : rawWho;
        await api('/records/task', {
          method: 'POST',
          json: {
            fairId,
            group: $('#qiNewGroup').value,
            title,
            state: 'Por fazer',
            handledBy,
            due: $('#qiNewDue').value,
            notes: $('#qiNewNotes').value.trim(),
            noteColor: $('#qiNewNoteColor')?.value || '',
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

    $$('.qi-capa-row').forEach((rowEl) => {
      rowEl.querySelectorAll('select, input').forEach((inp) => {
        inp.onchange = () => {
          if (inp.dataset.capaField === 'handledBy' && inp.value === '__custom__') {
            return openCustomHandlerBar({ type: 'row', rowEl });
          }
          return saveItemRow(rowEl);
        };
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
