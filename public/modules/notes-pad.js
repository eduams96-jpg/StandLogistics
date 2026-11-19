// Stand Logistics — Bloco de Notas Operacional (Persistente em SQLite)

export async function openNotesPadModal(ctx, initialFairId = '', initialNoteId = '') {
  const { $, $$, esc, fmtDate, api, records, modal, closeModal, toast } = ctx;
  const [notesRaw, fairsRaw] = await Promise.all([
    records('note', { archived: 'all' }).catch(() => []),
    records('fair', { archived: 'all' }).catch(() => []),
  ]);
  let notes = (notesRaw || [])
    .filter((n) => !n.archived)
    .sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')),
    );
  const fairs = (fairsRaw || []).filter((f) => !f.archived && !f.isClosed);
  const fairMap = new Map((fairsRaw || []).map((f) => [String(f.id), f]));

  if (!notes.length) {
    const created = await api('/records/note', {
      method: 'POST',
      json: {
        title: 'Bloco de Notas Geral',
        content: '',
        fairId: initialFairId || '',
        pinned: true,
        updatedAt: new Date().toISOString(),
      },
    }).catch(() => null);
    if (created?.item) notes = [created.item];
  }

  let activeId =
    (initialNoteId && notes.find((n) => String(n.id) === String(initialNoteId))?.id) ||
    (initialFairId && notes.find((n) => String(n.fairId) === String(initialFairId))?.id) ||
    notes[0]?.id ||
    '';
  let filterFair = initialFairId || '';

  const render = () => {
    const visible = filterFair ? notes.filter((n) => String(n.fairId || '') === String(filterFair)) : notes;
    const current = visible.find((n) => String(n.id) === String(activeId)) || visible[0] || null;
    if (current) activeId = current.id;

    modal(`
      <div class="modal-head">
        <div>
          <h3>📝 Bloco de Notas & Apontamentos</h3>
          <small>Guarda notas rápidas, lembretes de telefone, medidas e apontamentos por feira ou gerais.</small>
        </div>
        <button class="btn" data-close>Fechar</button>
      </div>
      <div class="npd-grid-gtc-gap14-mh">
        <div class="npd-br-pr-flex-column">
          <div class="npd-flex-gap6">
            <button type="button" class="btn primary npd-f" id="npNewBtn">+ Nova Nota</button>
          </div>
          <select id="npFilterFair" class="npd-w100pc-p7-bd-r">
            <option value="">Todas as Notas (${notes.length})</option>
            ${fairs.map((f) => `<option value="${esc(f.id)}" ${String(f.id) === String(filterFair) ? 'selected' : ''}>🌍 ${esc(f.name)}</option>`).join('')}
          </select>
          <div class="npd-grid-gap6-scroll-maxh">
            ${
              visible
                .map((n) => {
                  const fName = fairMap.get(String(n.fairId))?.name || '';
                  const isAct = String(n.id) === String(current?.id);
                  return (
                    `<button type="button" data-np-pick="${esc(n.id)}"
                    style="text-align:left;padding:9px 10px;border-radius:8px;border:1px solid ${isAct ? '#2563eb' : '#e2e8f0'};background:${isAct ? '#eff6ff' : '#fff'};cursor:pointer">
                <div class="npd-flex-between-aicenter-gap4">
                  <b class="npd-fs12p5-c-o-to">${n.pinned ? '📌 ' : ''}${esc(n.title || 'Sem título')}</b>
                </div>
                ${fName ? `<small class="npd-blk-c-fs10p5-mt2">🌍 ${esc(fName)}</small>` : ''}
                <small
                  class="npd-blk-c-fs10p5-mt22">` +
                    `${esc((n.content || '').slice(0, 45) || 'Nota vazia...')}</small>
              </button>`
                  );
                })
                .join('') || '<div class="empty npd-p16">Sem notas neste filtro.</div>'
            }
          </div>
        </div>
        <div class="npd-flex-column-gap10">
          ${
            current
              ? `
            <div class="npd-grid-gtc-gap8-aicenter">
              <input id="npTitle" value="${esc(current.title || '')}" placeholder="Título da nota..."
                class="npd-b700-fs14-p8-10-bd">
              <select id="npFair" class="npd-p8-bd-r-fs12">
                <option value="">(Nota Geral)</option>
                ${fairs.map((f) => `<option value="${esc(f.id)}" ${String(f.id) === String(current.fairId) ? 'selected' : ''}>🌍 ${esc(f.name)}</option>`).join('')}
              </select>
              <button type="button" class="btn" id="npPinBtn" title="Fixar no topo">${current.pinned ? '📌 Fixada' : '📍 Fixar'}</button>
              <button type="button" class="btn danger" id="npDelBtn" title="Eliminar nota">🗑️</button>
            </div>
            <textarea id="npContent" rows="13"
              placeholder="Escreve aqui os teus apontamentos, contactos temporários, medidas, lembretes..."
              class="npd-f-w100pc-p12-bd">${esc(current.content || '')}</textarea>
            <div class="npd-flex-between-aicenter">
              <small class="npd-c" id="npStatus">Última atualização: ${fmtDate((current.updatedAt || '').slice(0, 10)) || 'Agora'}</small>
              <div class="npd-flex-gap8">
                <button type="button" class="btn primary" id="npSaveBtn">💾 Guardar Nota</button>
              </div>
            </div>
          `
              : '<div class="empty">Seleciona ou cria uma nota à esquerda.</div>'
          }
        </div>
      </div>
    `);

    const saveCurrent = async (silent = false) => {
      if (!current) return;
      const patch = {
        ...current,
        title: $('#npTitle')?.value?.trim() || 'Nota sem título',
        fairId: $('#npFair')?.value || '',
        content: $('#npContent')?.value || '',
        updatedAt: new Date().toISOString(),
      };
      const res = await api('/records/note/' + encodeURIComponent(current.id), {
        method: 'PATCH',
        json: patch,
      });
      const idx = notes.findIndex((n) => String(n.id) === String(current.id));
      if (idx >= 0) notes[idx] = res?.item || patch;
      if (!silent) {
        toast('Nota guardada');
        render();
      } else if ($('#npStatus')) {
        $('#npStatus').textContent = '✓ Guardado automaticamente';
      }
    };

    if ($('#npSaveBtn')) $('#npSaveBtn').onclick = () => saveCurrent(false);
    if ($('#npContent')) {
      let timer = null;
      $('#npContent').oninput = () => {
        if ($('#npStatus')) $('#npStatus').textContent = 'A guardar...';
        clearTimeout(timer);
        timer = setTimeout(() => saveCurrent(true), 700);
      };
    }
    if ($('#npTitle')) $('#npTitle').onchange = () => saveCurrent(true);
    if ($('#npFair')) $('#npFair').onchange = () => saveCurrent(false);
    if ($('#npPinBtn')) {
      $('#npPinBtn').onclick = async () => {
        current.pinned = !current.pinned;
        await saveCurrent(false);
      };
    }
    if ($('#npDelBtn')) {
      $('#npDelBtn').onclick = async () => {
        if (!confirm('Eliminar esta nota?')) return;
        await api('/records/note/' + encodeURIComponent(current.id), { method: 'DELETE' });
        notes = notes.filter((n) => String(n.id) !== String(current.id));
        activeId = notes[0]?.id || '';
        toast('Nota eliminada');
        render();
      };
    }
    if ($('#npFilterFair')) {
      $('#npFilterFair').onchange = (e) => {
        filterFair = e.target.value;
        render();
      };
    }
    if ($('#npNewBtn')) {
      $('#npNewBtn').onclick = async () => {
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
          notes.unshift(res.item);
          activeId = res.item.id;
          render();
          $('#npTitle')?.select();
        }
      };
    }
    $$('[data-np-pick]').forEach((btn) => {
      btn.onclick = async () => {
        if (current && $('#npContent') && $('#npContent').value !== (current.content || '')) {
          await saveCurrent(true);
        }
        activeId = btn.dataset.npPick;
        render();
      };
    });
  };

  render();
}
