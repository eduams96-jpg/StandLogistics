// Ficha da Feira: ações do Quadro da equipa (passe, ida/volta, alojamento, quarto, adicionar à equipa).
// O quadro é desenhado em people-board.js; aqui só se liga o comportamento através dos data-attributes.
// ctx: { api, toast, openQuickTravel(fid, opts), openQuickStay(fid, opts), revealFairElement(el, prefer) }
// d: dados da ficha (d.accommodation); reopen(fairId) redesenha a ficha depois de gravar.
const stayName = (a) => a.hotel || a.name || 'alojamento';

function stayGrid(stayId) {
  const list = document.querySelectorAll('#fairRoomingGrids [data-rg-stay]');
  return (
    [...list].find((el) => el.dataset.rgStay === String(stayId)) || document.getElementById('fairSecStay')
  );
}

export function bindPeopleBoard(fairId, ctx = {}, d = {}, reopen = () => {}) {
  const sec = document.getElementById('fairSecTeam');
  if (!sec) return;
  const { api, toast, openQuickTravel, openQuickStay, revealFairElement } = ctx;
  const fail = (what, e) => toast(`${what}: ${e?.message || e}`);

  let offMenu = null;
  const closeMenu = () => {
    sec.querySelector('.people-menu')?.remove();
    offMenu?.();
    offMenu = null;
  };

  const saveBadge = async (sel) => {
    const prev = [...sel.options].find((o) => o.defaultSelected)?.value ?? sel.value;
    try {
      const id = sel.dataset.peopleBadge;
      const old = (await api('/records/fair_team/' + encodeURIComponent(id))).item;
      await api('/records/fair_team/' + encodeURIComponent(id), {
        method: 'PATCH',
        json: { ...old, badgeType: 'Montagem / Desmontagem', badgeStatus: sel.value },
      });
      toast('Passe atualizado');
      await reopen(fairId);
    } catch (e) {
      sel.value = prev;
      fail('Não foi possível gravar o passe', e);
    }
  };

  const join = async (stayId, workerId) => {
    try {
      const stay = (await api('/records/accommodation/' + encodeURIComponent(stayId))).item;
      const workerIds = [...new Set([...(stay.workerIds || []).map(String), String(workerId)])];
      await api('/records/accommodation/' + encodeURIComponent(stayId), {
        method: 'PATCH',
        json: { ...stay, workerIds },
      });
      await reopen(fairId);
      const grid = stayGrid(stayId);
      revealFairElement?.(grid, 'preparar');
      grid?.scrollIntoView({ block: 'center' });
    } catch (e) {
      fail('Não foi possível juntar ao alojamento', e);
    }
  };

  const stayMenu = (btn) => {
    const wid = btn.dataset.peopleStay;
    const stays = d.accommodation || [];
    const wasOpen = btn.nextElementSibling?.classList.contains('people-menu');
    closeMenu();
    if (wasOpen) return;
    if (!stays.length) return openQuickStay(fairId, { onlyWorkerIds: [wid] });
    const menu = document.createElement('div');
    menu.className = 'people-menu';
    menu.setAttribute('role', 'menu');
    const item = (attrs, text) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'link-btn';
      b.setAttribute('role', 'menuitem');
      for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
      b.textContent = text;
      menu.append(b);
    };
    for (const a of stays)
      item({ 'data-people-join': a.id, 'data-people-worker': wid }, `Juntar a ${stayName(a)}`);
    item({ 'data-people-newstay': wid }, 'Novo alojamento…');
    btn.after(menu);
    const onKey = (e) => e.key === 'Escape' && closeMenu();
    setTimeout(() => {
      if (!menu.isConnected) return;
      document.addEventListener('click', closeMenu);
      document.addEventListener('keydown', onKey);
      offMenu = () => {
        document.removeEventListener('click', closeMenu);
        document.removeEventListener('keydown', onKey);
      };
    }, 0);
  };

  sec.addEventListener('change', (e) => {
    const sel = e.target.closest?.('select[data-people-badge]');
    if (sel) saveBadge(sel);
  });

  sec.addEventListener('click', async (e) => {
    const t = e.target.closest?.(
      '[data-people-leg],[data-people-stay],[data-people-join],[data-people-newstay],[data-people-room],[data-people-add]',
    );
    if (!t || !sec.contains(t)) return;
    const ds = t.dataset;
    if (ds.peopleLeg) return openQuickTravel(fairId, { onlyWorkerIds: [ds.peopleWorker] });
    if (ds.peopleStay) return stayMenu(t);
    if (ds.peopleJoin) return join(ds.peopleJoin, ds.peopleWorker);
    if (ds.peopleNewstay) return openQuickStay(fairId, { onlyWorkerIds: [ds.peopleNewstay] });
    if (ds.peopleRoom) {
      const grid = stayGrid(ds.peopleRoom);
      revealFairElement?.(grid, 'preparar');
      return grid?.scrollIntoView({ block: 'center' });
    }
    if (ds.peopleAdd) {
      try {
        await api('/records/fair_team', {
          method: 'POST',
          json: { fairId, workerId: ds.peopleAdd, role: '' },
        });
        await reopen(fairId);
      } catch (err) {
        fail('Não foi possível adicionar à equipa', err);
      }
    }
  });
}
