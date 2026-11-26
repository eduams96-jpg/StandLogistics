import { buildUnifiedCapaModel, capaGroupsFor, capaRowOrderKey } from './capa-model.js';
import { QI_CAPA_ITEMS, getCapaTemplate, setCapaTemplate, syncStalePlateReminders } from '../capa-tasks.js';
import { openProcessDeliverySheet } from './proposals.js';
import { askText } from '../ask-dialog.js';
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

// Cor de fundo de «Quem Trata»: nós, cliente ou outra entidade.
export const whoClass = (who = '') =>
  who === 'Nós' || !who ? 'qcp-who-us' : who === 'Cliente' ? 'qcp-who-client' : 'qcp-who-other';

// Link escrito sem protocolo («www…») abre como https.
export const normalizeLink = (v = '') => {
  const s = String(v || '').trim();
  if (!s) return '';
  return /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
};

// Modal da Capa da Feira. As alterações ficam pendentes até «Guardar» (ou guardar ao fechar).
export async function openFairCapaModal(fairId, fairDataFn, ctx) {
  const { $, $$, esc, api, modal, closeModal, toast, openFairDetail } = ctx;
  let d = await fairDataFn(fairId);
  let fair = d.fair || {};
  let pendingCustomTarget = null;
  let dirtyRows = new Set();
  let orderDirty = false;
  let saving = false;
  await syncStalePlateReminders({ fairId, fair, tasks: d.task || [], api }).catch(() => {});

  const refreshData = async () => {
    d = await fairDataFn(fairId);
    fair = d.fair || {};
  };

  const triggerAlertsSync = () => {
    api('/automations/evaluate', { method: 'POST' }).catch(() => {});
  };

  const openLink = (url) => {
    const u = normalizeLink(url);
    if (!u) return;
    if (window.standDesktop?.openExternal && /^(https|mailto):/i.test(u))
      window.standDesktop.openExternal(u).catch(() => window.open(u, '_blank', 'noopener'));
    else window.open(u, '_blank', 'noopener');
  };

  const pendingCount = () => dirtyRows.size + (orderDirty ? 1 : 0);

  const renderModal = () => {
    dirtyRows = new Set();
    orderDirty = false;
    const items = buildUnifiedCapaModel(fair, d.task || [], d.requirement || []);
    const activeItems = items.filter((x) => x.state !== 'Não aplicável');
    const completedCount = activeItems.filter((x) => x.state === 'Concluído').length;
    const groups = capaGroupsFor(fair, items);
    const handlers = [
      ...new Set([
        'Nós',
        'Cliente',
        ...readCustomHandlers(),
        ...items
          .flatMap((x) => [x.handledBy, ...(x.subItems || []).map((s) => s?.handledBy)])
          .filter(Boolean),
      ]),
    ];
    const handlerLabel = (h) => (h === 'Nós' ? '🏢 Nós (QI)' : h === 'Cliente' ? '👤 Cliente' : `👥 ${h}`);
    const handlerOptions = (sel, blank = false) =>
      (blank ? `<option value="" ${sel ? '' : 'selected'}>—</option>` : '') +
      handlers
        .map(
          (h) => `<option value="${esc(h)}" ${h === sel ? 'selected' : ''}>${esc(handlerLabel(h))}</option>`,
        )
        .join('') +
      '<option value="__custom__">+ Outro...</option>';
    const colorOptions = (sel) =>
      NOTE_COLORS.map(
        ([v, dot, lbl]) =>
          `<option value="${v}" title="${lbl}" ${v === (sel || '') ? 'selected' : ''}>${dot} ${lbl}</option>`,
      ).join('');
    const STATES = [
      ['Por fazer', '⏳ Pendente'],
      ['Em curso', '🔄 Pedido / Curso'],
      ['Concluído', '✓ OK / Concluído'],
      ['Não aplicável', '— N/A'],
    ];
    // Linha da Capa: a mãe e as sublinhas partilham o mesmo markup (sub = recuada, sem ordenar/link).
    const rowHtml = (item, sub) => {
      const isDone = item.state === 'Concluído';
      const isNa = item.state === 'Não aplicável';
      const rowCls = `${sub ? ' is-sub' : ''}${isDone ? ' is-done' : isNa ? ' is-na' : ''}`;
      const stCls = isDone ? ' st-done' : item.state === 'Em curso' ? ' st-prog' : isNa ? ' st-na' : '';
      const noteCls = item.noteColor ? ` qcp-note-${esc(item.noteColor)}` : '';
      const chip = sub ? '' : subChip(item.subItems);
      return `<div class="qi-capa-row${rowCls}">
                <select data-capa-field="state" class="qcp-state-sel${stCls}">
                  ${STATES.map(
                    ([val, lbl]) =>
                      `<option value="${val}" ${
                        item.state === val || (val === 'Por fazer' && item.state === 'Por tratar')
                          ? 'selected'
                          : ''
                      }>${lbl}</option>`,
                  ).join('')}
                </select>
                <span class="qcp-label-cell">
                  <input data-capa-field="label" ${sub ? 'data-sub-text placeholder="Ex.: Stand A12"' : ''} value="${esc(item.label)}" class="qcp-row-label"
                    title="Clica para editar o texto da alínea">
                  ${chip ? `<span class="qcp-sub-chip" title="Sublinhas feitas">${chip}</span>` : ''}
                </span>
                <select data-capa-field="handledBy" ${sub ? `data-was="${esc(item.handledBy || '')}"` : ''} class="qcp-p5-6-bd-r-fs12 ${whoClass(item.handledBy)}">${handlerOptions(
                  sub ? item.handledBy || '' : item.handledBy || 'Nós',
                  sub,
                )}</select>
                <span class="qcp-due-cell">
                  <input type="date" data-capa-field="due" value="${esc(item.due || '')}"
                    class="qcp-p5-6-bd-r-fs12" title="Data limite (gera alerta automático)">
                  ${
                    sub
                      ? ''
                      : `<input type="hidden" data-capa-field="link" value="${esc(item.link || '')}">
                  <button type="button" class="icon-btn qcp-link-btn${item.link ? '' : ' is-empty'}" data-capa-link-btn
                    title="${esc(item.link ? `${item.link} (clique direito para alterar)` : 'Juntar link')}">🔗</button>`
                  }
                </span>
                <div class="qcp-note-cell${noteCls}">
                  <input data-capa-field="notes" value="${esc(item.notes || '')}" placeholder="Notas..."
                    class="qcp-p5-8-bd-r-fs12">
                  <select data-capa-field="noteColor" class="qcp-color-sel" aria-label="Cor da nota"
                    title="Cor da nota">${colorOptions(item.noteColor || '')}</select>
                </div>
                <span class="qcp-row-tools">
                  ${
                    sub
                      ? `<button type="button" class="icon-btn danger" data-sub-del title="Tirar sublinha">×</button>`
                      : `<button type="button" class="icon-btn${(item.subItems || []).length ? ' is-on' : ''}" data-sub-add title="Adicionar sublinha">＋</button>
                  <button type="button" class="icon-btn" data-row-move="-1" title="Subir">↑</button>
                  <button type="button" class="icon-btn" data-row-move="1" title="Descer">↓</button>
                  <button type="button" class="icon-btn danger" data-capa-del="${esc(item.key)}"
                    title="Remover esta alínea da feira">×</button>`
                  }
                </span>
              </div>`;
    };
    const subLineHtml = (s = {}) =>
      rowHtml(
        {
          label: s.text || '',
          state: s.state || (s.done ? 'Concluído' : 'Por fazer'),
          handledBy: s.handledBy || '',
          due: s.due || '',
          notes: s.notes || '',
          noteColor: s.noteColor || '',
        },
        true,
      );
    const subChip = (subs) => {
      const list = (subs || []).filter((s) => String(s.text || '').trim());
      return list.length ? `${list.filter((s) => s.done).length}/${list.length}` : '';
    };

    modal(
      `<div class="modal-head ux-modal-head-dark">
      <div>
        <h3 class="ux-modal-title-dark">📋 Capa da Feira · Requisitos & Tarefas Operacionais</h3>
        <small class="ux-modal-sub-dark">${esc(fair.name || 'Feira')} ` +
        `· ${completedCount}/${activeItems.length} concluídos · Alíneas com Data Limite ` +
        `sincronizam com 🔔 Alertas e ⚡ Hoje</small>
      </div>
      <button class="btn" type="button" id="qiCapaCloseBtn" data-close>Fechar</button>
    </div>

    <div class="qcp-bg-p12-18-bb-flex">
      <div class="qcp-flex-gap8-aicenter-wrap">
        <button type="button" class="btn primary" id="qiAddCapaItemBtn">+ Adicionar Alínea / Ponto</button>
        <button type="button" class="btn" id="qiCapaSaveBtn" disabled>💾 Guardar alterações</button>
        <small class="ux-muted" id="qiCapaPending"></small>
      </div>
      <div class="ux-btn-row-wrap">
        <button type="button" class="btn" id="qiCapaTemplateBtn" title="Alíneas-padrão de todas as feiras">⚙ Modelo</button>
        <button type="button" class="btn" id="qiPrintCapaBtn">🖨️ Imprimir Capa</button>
        <button type="button" class="btn" id="qiExportCapaCsvBtn">📊 Exportar Excel (.csv)</button>
        <button type="button" class="btn" id="qiDeliverySheetBtn">📝 Folha de Entrega Processo</button>
      </div>
    </div>

    <div id="qiTemplateBar" class="hidden qcp-template-bar"></div>

    <div id="qiCustomHandlerBar" class="hidden qcp-custom-bar">
      <label class="qcp-fs11-b700" for="qiCustomHandlerInput">Nova pessoa / entidade para "Quem Trata":</label>
      <input id="qiCustomHandlerInput" type="text" placeholder="Ex: Carlos Silva / Parceiro Local">
      <button type="button" class="btn primary compact" id="qiCustomHandlerSaveBtn">✓ Adicionar</button>
      <button type="button" class="btn compact" id="qiCustomHandlerCancelBtn">Cancelar</button>
    </div>

    <div id="qiNewItemBar" class="hidden qcp-bg-p12-18-bb">
      <form id="qiNewItemForm" class="qcp-grid-gtc-gap8-aiend">
        <label class="qcp-fs11-b700">Grupo<select id="qiNewGroup" class="qcp-p7-bd-r">${groups
          .map((g) => `<option value="${esc(g)}">${esc(g)}</option>`)
          .join('')}</select></label>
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

    <div class="qcp-p14-18-maxh-scroll-grid" id="qiCapaGroups">
      ${groups
        .map((group) => {
          const groupItems = items.filter((x) => x.group === group);
          if (!groupItems.length) return '';
          return `
        <div class="qcp-bg-bd-r-p12-14" data-capa-group="${esc(group)}">
          <div class="ux-toolbar qcp-group-head">
            <b class="qcp-fs12-tt-c-ls">${esc(group)} (${
              groupItems.filter((x) => x.state === 'Concluído').length
            }/${groupItems.length})</b>
            <span class="qcp-move"><button type="button" class="icon-btn" data-group-move="-1" title="Subir quadro">↑</button><button
              type="button" class="icon-btn" data-group-move="1" title="Descer quadro">↓</button></span>
          </div>
          <div class="qcp-grid-gap6">
            <div class="qcp-grid-gtc-gap8-fs10p5">
              <span>Estado</span>
              <span>Alínea / Descrição</span>
              <span>Quem Trata</span>
              <span>Data Limite</span>
              <span>Notas</span>
              <span></span>
            </div>
            ${groupItems
              .map(
                (item) => `
              <div class="qi-capa-item" data-capa-key="${esc(item.key)}" data-order-key="${esc(capaRowOrderKey(item))}">
              ${rowHtml(item, false)}
              <div data-sub-list class="qcp-sub-list">${(item.subItems || []).map(subLineHtml).join('')}</div>
              </div>`,
              )
              .join('')}
          </div>
        </div>`;
        })
        .join('')}
    </div>`,
    );

    const modalBox = $('#modal .modal-box');
    if (modalBox) modalBox.style.width = 'min(1180px, 96vw)';

    const paintPending = () => {
      const n = pendingCount();
      const btn = $('#qiCapaSaveBtn');
      if (btn) {
        btn.disabled = !n || saving;
        if (!btn.disabled) btn.removeAttribute('aria-disabled');
        btn.classList.toggle('primary', !!n);
        btn.textContent = n ? `💾 Guardar alterações (${n})` : '💾 Guardar alterações';
      }
      const lbl = $('#qiCapaPending');
      if (lbl) lbl.textContent = n ? 'Alterações por guardar' : '';
      const box = $('#modalContainer');
      if (box) {
        if (n) box.dataset.dirty = '1';
        else delete box.dataset.dirty;
      }
    };
    const markRow = (itemEl) => {
      dirtyRows.add(itemEl.dataset.capaKey);
      itemEl.classList.add('is-dirty');
      paintPending();
    };

    if ($('#qiAddCapaItemBtn')) {
      $('#qiAddCapaItemBtn').onclick = () => {
        $('#qiNewItemBar')?.classList.toggle('hidden');
        $('#qiNewTitle')?.focus();
      };
    }
    if ($('#qiCancelNewItem')) {
      $('#qiCancelNewItem').onclick = () => $('#qiNewItemBar')?.classList.add('hidden');
    }

    const readSubs = (itemEl) =>
      [...itemEl.querySelectorAll('.qi-capa-row.is-sub')]
        .map((l) => {
          const v = (f) => l.querySelector(`[data-capa-field="${f}"]`)?.value ?? '';
          const state = v('state') || 'Por fazer';
          return {
            text: v('label').trim(),
            done: state === 'Concluído',
            state,
            handledBy:
              v('handledBy') === '__custom__'
                ? l.querySelector('[data-was]')?.dataset.was || ''
                : v('handledBy'),
            due: v('due'),
            notes: v('notes').trim(),
            noteColor: v('noteColor'),
          };
        })
        .filter((s) => s.text);

    const rowPayload = (itemEl, item) => {
      const val = (f) => itemEl.querySelector(`:scope > .qi-capa-row [data-capa-field="${f}"]`)?.value ?? '';
      const state = val('state') || 'Por fazer';
      const rawWho = val('handledBy') || 'Nós';
      const due = val('due');
      return {
        fairId,
        group: item.group,
        title: val('label').trim() || item.label,
        state,
        handledBy: rawWho === '__custom__' ? item.handledBy || 'Nós' : rawWho,
        due,
        dueManuallyEdited: due !== (item.due || '') ? true : !!item.dueManuallyEdited,
        notes: val('notes').trim(),
        noteColor: val('noteColor'),
        link: normalizeLink(val('link')),
        subItems: readSubs(itemEl),
        qiCapaId: item.qiCapaId || '',
        completedAt: state === 'Concluído' ? new Date().toISOString() : '',
      };
    };

    // Grava todas as linhas alteradas e a ordem dos quadros/linhas, depois redesenha uma vez.
    const saveAll = async () => {
      if (saving || !pendingCount()) return true;
      saving = true;
      paintPending();
      try {
        for (const key of dirtyRows) {
          const itemEl = $(`.qi-capa-item[data-capa-key="${CSS.escape(key)}"]`);
          const item = items.find((x) => x.key === key);
          if (!itemEl || !item) continue;
          const payload = rowPayload(itemEl, item);
          if (item.recordId)
            await api(`/records/${item.recordType}/${encodeURIComponent(item.recordId)}`, {
              method: 'PATCH',
              json: payload,
            });
          else await api('/records/task', { method: 'POST', json: payload });
        }
        if (orderDirty) {
          const capaGroupOrder = $$('[data-capa-group]').map((g) => g.dataset.capaGroup);
          const capaRowOrder = $$('.qi-capa-item').map((r) => r.dataset.orderKey);
          await api('/records/fair/' + encodeURIComponent(fairId), {
            method: 'PATCH',
            json: { ...fair, capaGroupOrder, capaRowOrder },
          });
        }
        triggerAlertsSync();
        saving = false;
        await refreshData();
        toast('Capa guardada');
        renderModal();
        if (openFairDetail) openFairDetail(fairId);
        return true;
      } catch (e) {
        saving = false;
        paintPending();
        toast('Erro ao guardar: ' + (e?.message || e));
        return false;
      }
    };
    $('#qiCapaSaveBtn').onclick = () => saveAll();

    $('#qiCapaCloseBtn').onclick = async () => {
      if (pendingCount()) {
        if (
          confirm(
            pendingCount() === 1
              ? 'Guardar a alteração antes de fechar?'
              : `Guardar as ${pendingCount()} alterações antes de fechar?`,
          )
        ) {
          if (!(await saveAll())) return;
        } else if (!confirm('Fechar sem guardar? As alterações perdem-se.')) return;
      }
      const box = $('#modalContainer');
      if (box) delete box.dataset.dirty;
      closeModal();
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
    const addHandlerOption = (sel, name) => {
      if (!sel || [...sel.options].some((o) => o.value === name)) return;
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = `👥 ${name}`;
      sel.insertBefore(opt, sel.lastElementChild);
    };
    if ($('#qiCustomHandlerCancelBtn')) {
      $('#qiCustomHandlerCancelBtn').onclick = () => {
        if (pendingCustomTarget?.type === 'new' && $('#qiNewHandledBy')) $('#qiNewHandledBy').value = 'Nós';
        else if (pendingCustomTarget?.sel) {
          const item = items.find((x) => x.key === pendingCustomTarget.itemEl.dataset.capaKey);
          const sel = pendingCustomTarget.sel;
          sel.value = sel.dataset.was ?? (item?.handledBy || 'Nós');
        }
        closeCustomHandlerBar();
      };
    }
    if ($('#qiCustomHandlerSaveBtn')) {
      $('#qiCustomHandlerSaveBtn').onclick = () => {
        const name = saveCustomHandler($('#qiCustomHandlerInput')?.value || '');
        if (!name) return toast('Indica o nome da pessoa ou entidade.');
        const target = pendingCustomTarget;
        closeCustomHandlerBar();
        if (target?.type === 'row' && target.itemEl) {
          const sel = target.sel;
          addHandlerOption(sel, name);
          sel.value = name;
          if (sel.dataset.was !== undefined) sel.dataset.was = name;
          sel.className = `qcp-p5-6-bd-r-fs12 ${whoClass(name)}`;
          markRow(target.itemEl);
        }
        if (target?.type === 'new') {
          const sel = $('#qiNewHandledBy');
          addHandlerOption(sel, name);
          if (sel) sel.value = name;
        }
        toast(`"${name}" adicionado a Quem Trata`);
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
        if (pendingCount() && !(await saveAll())) return;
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
    $('#qiDeliverySheetBtn').onclick = () =>
      openProcessDeliverySheet({ fair, team: d.fair_team || [], workers: d.workers || [] }, ctx);
    $('#qiCapaTemplateBtn').onclick = () => toggleTemplateEditor();

    $$('.qi-capa-item').forEach((itemEl) => {
      itemEl.addEventListener('change', (e) => {
        const inp = e.target;
        if (inp.dataset.capaField === 'handledBy') {
          if (inp.value === '__custom__') return openCustomHandlerBar({ type: 'row', itemEl, sel: inp });
          if (inp.dataset.was !== undefined) inp.dataset.was = inp.value;
          inp.className = `qcp-p5-6-bd-r-fs12 ${whoClass(inp.value)}`;
        }
        if (inp.dataset.capaField === 'noteColor') {
          const cell = inp.closest('.qcp-note-cell');
          cell.className = `qcp-note-cell${inp.value ? ` qcp-note-${inp.value}` : ''}`;
        }
        if (inp.dataset.capaField === 'state') {
          const row = inp.closest('.qi-capa-row');
          row.classList.toggle('is-done', inp.value === 'Concluído');
          row.classList.toggle('is-na', inp.value === 'Não aplicável');
        }
        markRow(itemEl);
      });
      itemEl.addEventListener('input', (e) => {
        if (e.target.matches('input[type="text"], input:not([type]), [data-sub-text]')) markRow(itemEl);
      });
      const linkBtn = itemEl.querySelector('[data-capa-link-btn]');
      const linkInput = itemEl.querySelector('[data-capa-field="link"]');
      const askLink = async () => {
        const typed = await askText('Link (referência, pasta, portal da feira):', linkInput.value);
        if (typed === null) return;
        const next = normalizeLink(typed);
        if (next === linkInput.value) return;
        linkInput.value = next;
        linkBtn.classList.toggle('is-empty', !next);
        linkBtn.title = next ? `${next} (clique direito para alterar)` : 'Juntar link';
        markRow(itemEl);
      };
      linkBtn.onclick = () => (linkInput.value ? openLink(linkInput.value) : askLink());
      linkBtn.oncontextmenu = (e) => {
        e.preventDefault();
        askLink();
      };
      itemEl.querySelector('[data-sub-add]').onclick = () => {
        const list = itemEl.querySelector('[data-sub-list]');
        list.insertAdjacentHTML('beforeend', subLineHtml({}));
        list.lastElementChild.querySelector('[data-sub-text]').focus();
        markRow(itemEl);
      };
      itemEl.querySelector('[data-sub-list]').addEventListener('click', (e) => {
        const del = e.target.closest('[data-sub-del]');
        if (!del) return;
        del.closest('.qi-capa-row').remove();
        markRow(itemEl);
      });
      itemEl.querySelectorAll('[data-row-move]').forEach((b) => {
        b.onclick = () => {
          const up = b.dataset.rowMove === '-1';
          const sib = up ? itemEl.previousElementSibling : itemEl.nextElementSibling;
          if (!sib?.classList.contains('qi-capa-item')) return;
          if (up) sib.before(itemEl);
          else sib.after(itemEl);
          orderDirty = true;
          paintPending();
        };
      });
    });

    $$('[data-group-move]').forEach((b) => {
      b.onclick = () => {
        const box = b.closest('[data-capa-group]');
        const up = b.dataset.groupMove === '-1';
        const sib = up ? box.previousElementSibling : box.nextElementSibling;
        if (!sib?.matches('[data-capa-group]')) return;
        if (up) sib.before(box);
        else sib.after(box);
        orderDirty = true;
        paintPending();
        box.scrollIntoView({ block: 'nearest' });
      };
    });

    $$('[data-capa-del]').forEach((btn) => {
      btn.onclick = async () => {
        const key = btn.dataset.capaDel;
        const item = items.find((x) => x.key === key);
        if (!item || !confirm(`Remover a alínea "${item.label}" desta feira?`)) return;
        if (pendingCount() && !(await saveAll())) return;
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

    // ⚙ Modelo da Capa: alíneas-padrão de TODAS as feiras (renomear, mudar de grupo, esconder, acrescentar).
    const toggleTemplateEditor = () => {
      const bar = $('#qiTemplateBar');
      if (!bar.classList.contains('hidden')) return bar.classList.add('hidden');
      const tpl = getCapaTemplate();
      const hidden = new Set(tpl.hidden);
      const rows = [
        ...QI_CAPA_ITEMS.map((x) => ({
          id: x.id,
          group: tpl.groups[x.id] || x.group,
          label: tpl.labels[x.id] || x.label,
          base: true,
        })),
        ...tpl.extra.map((x) => ({ ...x, base: false })),
      ];
      const tplRow = (r) =>
        `<div class="qcp-tpl-row" data-tpl-id="${esc(r.id)}" data-tpl-base="${r.base ? '1' : ''}">` +
        `<label class="qcp-tpl-show"><input type="checkbox" data-tpl-show ${hidden.has(r.id) ? '' : 'checked'}> usar</label>` +
        `<input data-tpl-group value="${esc(r.group)}" list="qiTplGroups" aria-label="Grupo">` +
        `<input data-tpl-label value="${esc(r.label)}" aria-label="Alínea">` +
        (r.base
          ? '<span></span>'
          : `<button type="button" class="icon-btn danger" data-tpl-del title="Tirar do modelo">×</button>`) +
        `</div>`;
      bar.innerHTML =
        `<div class="qcp-tpl-head"><div><b>⚙ Modelo da Capa — todas as feiras</b>` +
        `<small>Muda nomes e grupos, desliga alíneas que não usas ou acrescenta novas. As tarefas já criadas nas feiras não mudam.</small></div>` +
        `<div class="ux-btn-row-wrap"><button type="button" class="btn" id="qiTplAdd">+ Alínea no modelo</button>` +
        `<button type="button" class="btn" id="qiTplReset">Repor padrão</button>` +
        `<button type="button" class="btn primary" id="qiTplSave">Guardar modelo</button>` +
        `<button type="button" class="btn" id="qiTplClose">Fechar</button></div></div>` +
        `<datalist id="qiTplGroups">${[...new Set(rows.map((r) => r.group))].map((g) => `<option value="${esc(g)}">`).join('')}</datalist>` +
        `<div class="qcp-tpl-list" id="qiTplList">${rows.map(tplRow).join('')}</div>`;
      bar.classList.remove('hidden');
      $('#qiTplClose').onclick = () => bar.classList.add('hidden');
      $('#qiTplAdd').onclick = () => {
        const id = `tpl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
        $('#qiTplList').insertAdjacentHTML(
          'beforeend',
          tplRow({ id, group: 'Vários', label: '', base: false }),
        );
        $('#qiTplList').lastElementChild.querySelector('[data-tpl-label]').focus();
      };
      $('#qiTplList').onclick = (e) => e.target.closest('[data-tpl-del]')?.closest('.qcp-tpl-row').remove();
      const persist = async (template) => {
        try {
          const cfg = (await api('/records/app_config/main').catch(() => null))?.item;
          if (cfg)
            await api('/records/app_config/main', {
              method: 'PATCH',
              json: { ...cfg, capaTemplate: template },
            });
          else
            await api('/records/app_config', {
              method: 'POST',
              json: { id: 'main', capaTemplate: template },
            });
          setCapaTemplate(template);
          toast('Modelo da Capa guardado');
          await refreshData();
          renderModal();
          if (openFairDetail) openFairDetail(fairId);
        } catch (e) {
          toast('Não foi possível guardar o modelo (só administradores): ' + (e?.message || e));
        }
      };
      $('#qiTplReset').onclick = () => {
        if (confirm('Repor as alíneas-padrão (apaga nomes, grupos e alíneas acrescentadas no modelo)?'))
          persist(null);
      };
      $('#qiTplSave').onclick = () => {
        const next = { labels: {}, groups: {}, hidden: [], extra: [] };
        for (const row of $$('.qcp-tpl-row')) {
          const id = row.dataset.tplId;
          const group = row.querySelector('[data-tpl-group]').value.trim() || 'Vários';
          const label = row.querySelector('[data-tpl-label]').value.trim();
          if (!row.querySelector('[data-tpl-show]').checked) next.hidden.push(id);
          if (row.dataset.tplBase) {
            const base = QI_CAPA_ITEMS.find((x) => x.id === id);
            if (label && label !== base.label) next.labels[id] = label;
            if (group !== base.group) next.groups[id] = group;
          } else if (label) next.extra.push({ id, group, label });
        }
        persist(next);
      };
    };
  };

  renderModal();
}
