// Stand Logistics — Bloco de Notas Operacional (Persistente em SQLite)
import { isActiveFair } from './fair-status/active.js';
import { openPrintableHtmlWindow } from './money/export.js';

// Resumo A4 de todas as notas (ou só das da feira filtrada), agrupadas por feira; fixadas primeiro.
export function notesSummaryHtml(
  notes = [],
  fairMap = new Map(),
  { esc, filterName = '', today = new Date() } = {},
) {
  const groups = new Map();
  for (const n of notes) {
    const key = fairMap.get(String(n.fairId || ''))?.name || 'Notas gerais';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(n);
  }
  const names = [...groups.keys()].sort((a, b) =>
    a === 'Notas gerais' ? 1 : b === 'Notas gerais' ? -1 : a.localeCompare(b, 'pt'),
  );
  const body = names
    .map(
      (name) =>
        `<h2>${esc(name)}</h2>` +
        groups
          .get(name)
          .map(
            (n) =>
              `<section class="note"><h3>${n.pinned ? '📌 ' : ''}${esc(n.title || 'Sem título')}</h3>` +
              `<small>Atualizada: ${esc(String(n.updatedAt || '').slice(0, 10) || '—')}</small>` +
              `<div class="txt">${esc(n.content || '') || '<i>Nota vazia</i>'}</div></section>`,
          )
          .join(''),
    )
    .join('');
  return `<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>Resumo de Notas</title><style>
    body{font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f172a;padding:24px;font-size:12px}
    h1{font-size:18px;margin:0 0 4px}h2{font-size:14px;margin:22px 0 8px;padding-bottom:4px;border-bottom:2px solid #0f172a}
    h3{font-size:12.5px;margin:0}small{color:#64748b;font-size:10px}
    .note{border:1px solid #e2e8f0;border-radius:6px;padding:8px 10px;margin:0 0 8px;break-inside:avoid}
    .txt{white-space:pre-wrap;margin-top:6px;line-height:1.45}
    .no-print{display:flex;justify-content:flex-end;margin-bottom:14px}
    .no-print button{padding:9px 18px;background:#0f172a;color:#fff;border:0;border-radius:6px;font-weight:700;cursor:pointer}
    @media print{body{padding:0}.no-print{display:none}}
  </style></head><body>
  <div class="no-print"><button>🖨️ Imprimir</button></div>
  <h1>Resumo de Notas${filterName ? ` · ${esc(filterName)}` : ''}</h1>
  <small>${notes.length} ${notes.length === 1 ? 'nota' : 'notas'} · ${today.toLocaleDateString('pt-PT')}</small>
  ${body || '<p>Sem notas.</p>'}
  </body></html>`;
}

export async function openNotesPadModal(ctx, initialFairId = '', initialNoteId = '', onChanged = null) {
  const { $, $$, esc, fmtDate, api, records, modal, toast } = ctx;
  const [notesRaw, fairsRaw] = await Promise.all([
    records('note', { archived: 'all' }).catch(() => []),
    records('fair', { archived: 'all' }).catch(() => []),
  ]);
  const sortNotes = (list) =>
    [...list].sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')),
    );
  let notes = sortNotes((notesRaw || []).filter((n) => !n.archived));
  const fairs = (fairsRaw || []).filter(isActiveFair);
  const fairMap = new Map((fairsRaw || []).map((f) => [String(f.id), f]));

  if (!notes.length) {
    const fallbackTitle = initialFairId
      ? `Notas · ${fairMap.get(String(initialFairId))?.name || 'Feira'}`
      : 'Bloco de Notas Geral';
    const created = await api('/records/note', {
      method: 'POST',
      json: {
        title: fallbackTitle,
        content: '',
        fairId: initialFairId || '',
        pinned: true,
        updatedAt: new Date().toISOString(),
      },
    }).catch(() => null);
    if (created?.item) notes = [created.item];
  }

  let filterFair =
    initialFairId && notes.some((n) => String(n.fairId || '') === String(initialFairId)) ? initialFairId : '';
  let activeId =
    (initialNoteId && notes.find((n) => String(n.id) === String(initialNoteId))?.id) ||
    (initialFairId && notes.find((n) => String(n.fairId || '') === String(initialFairId))?.id) ||
    notes[0]?.id ||
    '';
  let draft = null;
  let dirty = false;
  let hasPending = false;
  let autoTimer = null;

  modal('<div id="npHost"></div>', {
    wide: true,
    onClose: () => {
      clearTimeout(autoTimer);
      if (dirty && typeof onChanged === 'function') onChanged();
    },
  });

  const makeDraft = (fid = '') => {
    const fName = fairMap.get(String(fid))?.name || '';
    return {
      id: '',
      title: fName ? `Notas · ${fName}` : 'Nova Nota',
      content: '',
      fairId: fid || '',
      pinned: false,
      updatedAt: new Date().toISOString(),
    };
  };

  const renderSidebarList = (currentId) => {
    const box = $('#npListBox');
    if (!box) return;
    const visible = filterFair ? notes.filter((n) => String(n.fairId || '') === String(filterFair)) : notes;
    box.innerHTML =
      visible
        .map((n) => {
          const fName = fairMap.get(String(n.fairId))?.name || '';
          const isAct = String(n.id) === String(currentId);
          return `<button type="button" data-np-pick="${esc(n.id)}" class="npd-pick${isAct ? ' is-active' : ''}">
            <div class="npd-flex-between-aicenter-gap4">
              <b class="npd-fs12p5-c-o-to">${n.pinned ? '📌 ' : ''}${esc(n.title || 'Sem título')}</b>
            </div>
            ${fName ? `<small class="npd-blk-c-fs10p5-mt2">🌍 ${esc(fName)}</small>` : ''}
            <small class="npd-blk-c-fs10p5-mt22">${esc((n.content || '').slice(0, 160) || 'Nota vazia...')}</small>
          </button>`;
        })
        .join('') ||
      '<div class="empty npd-p16">Sem notas neste filtro — escreve à direita para criar.</div>';
    $$('[data-np-pick]').forEach((btn) => {
      btn.onclick = () => {
        clearTimeout(autoTimer);
        activeId = btn.dataset.npPick;
        draft = null;
        render();
      };
    });
  };

  const render = () => {
    const host = $('#npHost');
    if (!host) return;
    const visible = filterFair ? notes.filter((n) => String(n.fairId || '') === String(filterFair)) : notes;
    let current = visible.find((n) => String(n.id) === String(activeId)) || visible[0] || null;
    if (current) {
      activeId = current.id;
      draft = null;
    } else {
      draft = draft || makeDraft(filterFair);
      current = draft;
    }
    const fairOpts = fairs
      .map(
        (f) =>
          `<option value="${esc(f.id)}" ${String(f.id) === String(filterFair) ? 'selected' : ''}>` +
          `🌍 ${esc(f.name)}</option>`,
      )
      .join('');
    const noteFairOpts = fairs
      .map(
        (f) =>
          `<option value="${esc(f.id)}" ${String(f.id) === String(current.fairId || '') ? 'selected' : ''}>` +
          `🌍 ${esc(f.name)}</option>`,
      )
      .join('');
    const statusText = current.id
      ? `Última atualização: ${fmtDate((current.updatedAt || '').slice(0, 10)) || 'Agora'}`
      : 'Nova nota (guarda ao escrever ou clicar em Guardar)';

    host.innerHTML = `
      <div class="modal-head">
        <div>
          <h3>📝 Bloco de Notas</h3>
          <small>Guarda notas rápidas, lembretes de telefone, medidas e apontamentos por feira ou gerais.</small>
        </div>
        <div class="npd-flex-gap8">
          <button type="button" class="btn" id="npPrintBtn" title="Imprimir um resumo das notas do filtro atual">🖨️ Imprimir resumo</button>
          <button type="button" class="btn" id="npCloseBtn">Fechar</button>
        </div>
      </div>
      <div class="npd-grid-gtc-gap14-mh">
        <div class="npd-br-pr-flex-column">
          <div class="ux-btn-row">
            <button type="button" class="btn primary npd-f" id="npNewBtn">+ Nova Nota</button>
          </div>
          <select id="npFilterFair" class="npd-w100pc-p7-bd-r">
            <option value="">Todas as Notas (${notes.length})</option>
            ${fairOpts}
          </select>
          <div id="npListBox" class="npd-grid-gap6-scroll-maxh"></div>
        </div>
        <div class="npd-flex-column-gap10">
          <div class="npd-grid-gtc-gap8-aicenter">
            <input id="npTitle" type="text" value="${esc(current.title || '')}" placeholder="Título da nota..."
              class="npd-b700-fs14-p8-10-bd">
            <select id="npFair" class="npd-p8-bd-r-fs12">
              <option value="">(Nota Geral)</option>
              ${noteFairOpts}
            </select>
            <button type="button" class="btn" id="npPinBtn" title="Fixar no topo">${
              current.pinned ? '📌 Fixada' : '📍 Fixar'
            }</button>
            <button type="button" class="btn danger" id="npDelBtn" title="Eliminar nota" ${
              current.id ? '' : 'disabled'
            }>🗑️</button>
          </div>
          <textarea id="npContent" rows="10"
            placeholder="Escreve aqui os teus apontamentos, contactos temporários, medidas, lembretes..."
            class="npd-f-w100pc-p12-bd">${esc(current.content || '')}</textarea>
          <div class="npd-flex-between-aicenter">
            <small class="ux-muted" id="npStatus">${statusText}</small>
            <div class="npd-flex-gap8">
              <button type="button" class="btn primary" id="npSaveBtn">💾 Guardar Nota</button>
            </div>
          </div>
        </div>
      </div>`;

    renderSidebarList(current.id);

    const saveCurrent = async (silent = false) => {
      const titleEl = $('#npTitle');
      const fairEl = $('#npFair');
      const contentEl = $('#npContent');
      if (!titleEl || !contentEl) return;
      const patch = {
        ...current,
        title: titleEl.value.trim() || 'Nota sem título',
        fairId: fairEl?.value || '',
        content: contentEl.value || '',
        updatedAt: new Date().toISOString(),
      };
      if (!current.id) {
        const res = await api('/records/note', { method: 'POST', json: patch });
        const created = res?.item || { ...patch, id: res?.id || '' };
        notes = sortNotes([created, ...notes]);
        current = created;
        activeId = created.id;
        draft = null;
      } else {
        const res = await api('/records/note/' + encodeURIComponent(current.id), {
          method: 'PATCH',
          json: patch,
        });
        const updated = res?.item || patch;
        const idx = notes.findIndex((n) => String(n.id) === String(current.id));
        if (idx >= 0) notes[idx] = updated;
        current = updated;
        notes = sortNotes(notes);
      }
      hasPending = false;
      dirty = true;
      const box = $('#modalContainer');
      if (box) delete box.dataset.dirty;
      if ($('#npDelBtn')) $('#npDelBtn').disabled = !current.id;
      renderSidebarList(current.id);
      if (!silent) {
        toast('Nota guardada');
        render();
      } else if ($('#npStatus')) {
        $('#npStatus').textContent = '✓ Guardado automaticamente';
      }
    };

    const scheduleAuto = () => {
      hasPending = true;
      if ($('#npStatus')) $('#npStatus').textContent = 'A guardar...';
      clearTimeout(autoTimer);
      autoTimer = setTimeout(() => {
        saveCurrent(true).catch(() => {
          if ($('#npStatus')) $('#npStatus').textContent = 'Erro ao guardar automaticamente';
        });
      }, 600);
    };

    if ($('#npPrintBtn')) {
      $('#npPrintBtn').onclick = async () => {
        if (hasPending) await saveCurrent(true).catch(() => null);
        const list = filterFair ? notes.filter((n) => String(n.fairId || '') === String(filterFair)) : notes;
        const html = notesSummaryHtml(list, fairMap, {
          esc,
          filterName: filterFair ? fairMap.get(String(filterFair))?.name || '' : '',
        });
        openPrintableHtmlWindow(html, toast);
      };
    }
    if ($('#npCloseBtn')) {
      $('#npCloseBtn').onclick = async () => {
        clearTimeout(autoTimer);
        if (hasPending) await saveCurrent(true).catch(() => null);
        const box = $('#modalContainer');
        if (box) delete box.dataset.dirty;
        ctx.closeModal?.();
        if (dirty && typeof onChanged === 'function') onChanged();
      };
    }
    if ($('#npSaveBtn')) $('#npSaveBtn').onclick = () => saveCurrent(false);
    if ($('#npContent')) $('#npContent').oninput = scheduleAuto;
    if ($('#npTitle')) $('#npTitle').oninput = scheduleAuto;
    if ($('#npFair')) $('#npFair').onchange = () => saveCurrent(false);
    if ($('#npPinBtn')) {
      $('#npPinBtn').onclick = async () => {
        current.pinned = !current.pinned;
        await saveCurrent(false);
      };
    }
    if ($('#npDelBtn')) {
      $('#npDelBtn').onclick = async () => {
        if (!current.id || !confirm('Eliminar esta nota?')) return;
        await api('/records/note/' + encodeURIComponent(current.id), { method: 'DELETE' });
        notes = notes.filter((n) => String(n.id) !== String(current.id));
        activeId = notes[0]?.id || '';
        dirty = true;
        toast('Nota eliminada');
        render();
      };
    }
    if ($('#npFilterFair')) {
      $('#npFilterFair').onchange = (e) => {
        filterFair = e.target.value;
        draft = null;
        render();
      };
    }
    if ($('#npNewBtn')) {
      $('#npNewBtn').onclick = async () => {
        clearTimeout(autoTimer);
        const res = await api('/records/note', {
          method: 'POST',
          json: {
            title: 'Nova Nota',
            content: '',
            fairId: filterFair || '',
            pinned: false,
            updatedAt: new Date().toISOString(),
          },
        });
        if (res?.item) {
          notes = sortNotes([res.item, ...notes]);
          activeId = res.item.id;
          draft = null;
          dirty = true;
          render();
          $('#npTitle')?.focus();
          $('#npTitle')?.select();
        }
      };
    }
  };

  render();
}
