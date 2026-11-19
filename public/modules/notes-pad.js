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
      <div style="display:grid;grid-template-columns:250px minmax(0,1fr);gap:14px;min-height:420px">
        <div style="border-right:1px solid #e2e8f0;padding-right:12px;display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;gap:6px">
            <button type="button" class="btn primary" id="npNewBtn" style="flex:1">+ Nova Nota</button>
          </div>
          <select id="npFilterFair" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:7px;font-size:12px">
            <option value="">Todas as Notas (${notes.length})</option>
            ${fairs.map((f) => `<option value="${esc(f.id)}" ${String(f.id) === String(filterFair) ? 'selected' : ''}>🌍 ${esc(f.name)}</option>`).join('')}
          </select>
          <div style="display:grid;gap:6px;overflow-y:auto;max-height:330px">
            ${
              visible
                .map((n) => {
                  const fName = fairMap.get(String(n.fairId))?.name || '';
                  const isAct = String(n.id) === String(current?.id);
                  return (
                    `<button type="button" data-np-pick="${esc(n.id)}"
                    style="text-align:left;padding:9px 10px;border-radius:8px;border:1px solid ${isAct ? '#2563eb' : '#e2e8f0'};background:${isAct ? '#eff6ff' : '#fff'};cursor:pointer">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
                  <b style="font-size:12.5px;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${n.pinned ? '📌 ' : ''}${esc(n.title || 'Sem título')}</b>
                </div>
                ${fName ? `<small style="display:block;color:#2563eb;font-size:10.5px;margin-top:2px">🌍 ${esc(fName)}</small>` : ''}
                <small
                  style="display:block;color:#64748b;font-size:10.5px;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">` +
                    `${esc((n.content || '').slice(0, 45) || 'Nota vazia...')}</small>
              </button>`
                  );
                })
                .join('') || '<div class="empty" style="padding:16px">Sem notas neste filtro.</div>'
            }
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px">
          ${
            current
              ? `
            <div style="display:grid;grid-template-columns:1fr 190px auto auto;gap:8px;align-items:center">
              <input id="npTitle" value="${esc(current.title || '')}" placeholder="Título da nota..."
                style="font-weight:700;font-size:14px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px">
              <select id="npFair" style="padding:8px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px">
                <option value="">(Nota Geral)</option>
                ${fairs.map((f) => `<option value="${esc(f.id)}" ${String(f.id) === String(current.fairId) ? 'selected' : ''}>🌍 ${esc(f.name)}</option>`).join('')}
              </select>
              <button type="button" class="btn" id="npPinBtn" title="Fixar no topo">${current.pinned ? '📌 Fixada' : '📍 Fixar'}</button>
              <button type="button" class="btn danger" id="npDelBtn" title="Eliminar nota">🗑️</button>
            </div>
            <textarea id="npContent" rows="13"
              placeholder="Escreve aqui os teus apontamentos, contactos temporários, medidas, lembretes..."
              style="flex:1;width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:8px;font-size:13.5px;line-height:1.55;resize:vertical">${esc(current.content || '')}</textarea>
            <div style="display:flex;justify-content:space-between;align-items:center">
              <small style="color:#64748b" id="npStatus">Última atualização: ${fmtDate((current.updatedAt || '').slice(0, 10)) || 'Agora'}</small>
              <div style="display:flex;gap:8px">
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
