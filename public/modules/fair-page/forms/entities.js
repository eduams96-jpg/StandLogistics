import { openRoomPlannerImpl } from '../room-planner.js';
import { syncEntityAdjudicationCost } from '../../money/adjudication.js';
import { syncTransportRemoval } from '../../capa-tasks.js';
import { __pl } from '../pl.js';
export function createEntityForms(ctx, h) {
  const {
    $,
    $$,
    loadUiModule,
    records,
    esc,
    toast,
    api,
    modal,
    closeModal,
    accommodationIds,
    selectOptions,
    uploadAttachment,
    validateDateRange,
    accommodationRooms,
    isoDay,
  } = ctx;
  const openFairDetail = (...args) => h.openFairDetail(...args);
  const tfCtx = (...args) => h.tfCtx(...args);
  async function editFairStaffingNeeds(fid) {
    const { staffingNeedsEditorHtml, bindStaffingNeedsEditor, readStaffingNeeds } =
      await loadUiModule('staffingPlanning');
    const fair = (await api('/records/fair/' + encodeURIComponent(fid))).item;
    modal(
      `<div class="modal-head"><div><h3>Necessidades de equipa</h3><small>${esc(fair.name || 'Feira')} · define o mínimo planeado por função.</small></div><button class="btn"
        data-close>Fechar</button></div><form id="staffingNeedsForm" class="form">
        <label class="full"><span>Plano por função</span>${staffingNeedsEditorHtml(fair.staffingNeeds, { esc, simple: true })}</label><div class="modal-actions full"><button type="button"
        class="btn" data-close>Cancelar</button><button class="btn primary">Guardar plano</button></div></form>`,
    );
    bindStaffingNeedsEditor($('#staffingNeedsForm'));
    $('#staffingNeedsForm').onsubmit = async (e) => {
      e.preventDefault();
      const staffingNeeds = readStaffingNeeds($('#staffingNeedsForm'));
      await api('/records/fair/' + encodeURIComponent(fid), {
        method: 'PATCH',
        json: { ...fair, staffingNeeds },
      });
      closeModal();
      toast('Necessidades de equipa atualizadas');
      openFairDetail(fid);
    };
  }
  async function editPreparationCriteria(fid) {
    const { createPreparationEditor } = await import('../../fair-preparation-ui.js');
    return createPreparationEditor({
      $,
      $$,
      api,
      modal,
      esc,
      closeModal,
      toast,
      openFairDetail,
    }).editPreparationCriteria(fid);
  }
  async function deleteFairEntity(type, id, fid, label = 'Registo') {
    if (!confirm(`Eliminar ${label}? Esta ação fica registada no histórico.`)) return;
    if (type === 'project') {
      const r = await api('/projects/bulk-delete-safe', { method: 'POST', json: { ids: [id] } }),
        blocked = r.blocked?.[0];
      if (blocked)
        return toast(
          `Não é possível eliminar: este Projeto tem ${__pl(blocked.dependencies, 'registo associado', 'registos associados')}.`,
        );
      toast(`${label} eliminado`);
      return openFairDetail(fid, h.activeScope());
    }
    await api('/records/' + encodeURIComponent(type) + '/' + encodeURIComponent(id), { method: 'DELETE' });
    if (type === 'truck' || type === 'fair_transport_doc') {
      if (type === 'truck' && fid) {
        const costs = await api('/records/cost?fairId=' + encodeURIComponent(fid)).catch(() => ({
          items: [],
        }));
        for (const c of (costs?.items || []).filter(
          (x) => !x.archived && x.linkedEntityType === 'truck' && String(x.linkedEntityId) === String(id),
        )) {
          await api('/records/cost/' + encodeURIComponent(c.id), { method: 'DELETE' }).catch(() => {});
        }
      }
      if (fid) await syncTransportRemoval({ fairId: fid, api }).catch(() => {});
    }
    toast(`${label} eliminado`);
    openFairDetail(fid, h.activeScope());
  }
  async function editFairPoint(type, id, fid) {
    const old = (await api('/records/' + type + '/' + encodeURIComponent(id))).item;
    modal(
      `<div class="modal-head"><h3>Editar ${type === 'task' ? 'Tarefa' : 'Requisito'}</h3><button class="btn" data-close>Fechar</button></div><form id="editPointForm" class="form">
        <label class="full">Alínea / Título<input id="eptTitle" value="${esc(old.title || '')}"
        required></label><label>Quem Trata<select ` +
        `id="eptHandledBy">${['Nós', 'Cliente'].map((x) => `<option ${x === (old.handledBy || 'Nós') ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Data Limite / ` +
        `Prazo<input id="eptDue"
        type="date"
        value="${esc(old.due || '')}"></label><label>Estado<select ` +
        `id="eptState">${(type === 'task'
          ? ['Por fazer', 'Em curso', 'Concluído']
          : ['Por tratar', 'Em curso', 'Concluído', 'Não aplicável']
        )
          .map((x) => `<option ${x === old.state ? 'selected' : ''}>${x}</option>`)
          .join('')}</select>` +
        `</label><label class="full">Notas<textarea id="eptNotes"
        rows="2">${esc(old.notes || '')}</textarea></label><div class="modal-actions full"><button type="button" class="btn"
        data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#editPointForm').onsubmit = async (e) => {
      e.preventDefault();
      const due = $('#eptDue').value;
      const data = {
        ...old,
        title: $('#eptTitle').value.trim(),
        handledBy: $('#eptHandledBy').value,
        due,
        dueManuallyEdited: due !== (old.due || '') ? true : !!old.dueManuallyEdited,
        state: $('#eptState').value,
        notes: $('#eptNotes').value.trim(),
      };
      if (data.state === 'Concluído' && !data.completedAt) data.completedAt = new Date().toISOString();
      if (data.state !== 'Concluído') data.completedAt = '';
      await api('/records/' + type + '/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      api('/automations/evaluate', { method: 'POST', json: {} }).catch(() => {});
      closeModal();
      toast('Ponto atualizado e sincronizado');
      openFairDetail(fid);
    };
  }
  async function editFairContact(id, fid) {
    const old = (await api('/records/contact/' + encodeURIComponent(id))).item;
    modal(
      `<div class="modal-head"><h3>Editar contacto</h3><button class="btn" data-close>Fechar</button></div><form id="editContactForm" class="form">
        <label class="full">Nome / Entidade<input id="ecName" value="${esc(old.name || '')}" required></label><label>Função<input id="ecRole"
        value="${esc(old.role || '')}"></label><label>Telefone<input id="ecPhone" value="${esc(old.phone || '')}"></label><label>Email<input id="ecEmail" type="email"
        value="${esc(old.email || '')}"></label><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button>
        </div></form>`,
    );
    $('#editContactForm').onsubmit = async (e) => {
      e.preventDefault();
      await api('/records/contact/' + encodeURIComponent(id), {
        method: 'PATCH',
        json: {
          ...old,
          name: $('#ecName').value.trim(),
          role: $('#ecRole').value.trim(),
          phone: $('#ecPhone').value.trim(),
          email: $('#ecEmail').value.trim(),
        },
      });
      closeModal();
      openFairDetail(fid);
    };
  }
  async function editFairOccurrence(id, fid) {
    const old = (await api('/records/occurrence/' + encodeURIComponent(id))).item;
    modal(
      `<div class="modal-head"><h3>Editar ocorrência</h3><button class="btn" data-close>Fechar</button></div><form id="editOccurrenceForm" class="form"><label>Tipo<input id="eoType"
        value="${esc(old.type || '')}"></label><label>Data<input id="eoDate" type="date"
        value="${esc(old.date || '')}"></label><label>Severidade<select ` +
        `id="eoSeverity">${['Baixa', 'Média', 'Alta'].map((x) => `<option ${x === old.severity ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="full">` +
        `Descrição<textarea id="eoDesc"
        rows="3" required>${esc(old.description || '')}</textarea></label><label class="full">Resolução<textarea id="eoResolution" rows="2">${esc(old.resolution || '')}</textarea></label>
        <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#editOccurrenceForm').onsubmit = async (e) => {
      e.preventDefault();
      await api('/records/occurrence/' + encodeURIComponent(id), {
        method: 'PATCH',
        json: {
          ...old,
          type: $('#eoType').value.trim(),
          date: $('#eoDate').value,
          severity: $('#eoSeverity').value,
          description: $('#eoDesc').value.trim(),
          resolution: $('#eoResolution').value.trim(),
        },
      });
      closeModal();
      openFairDetail(fid);
    };
  }
  async function editFairTruck(id, fid, forceAdjudicate = false) {
    const m = await import('../../transport/truck-form.js');
    return m.openTruckForm(fid, tfCtx(), { id, forceAdjudicate });
  }
  async function editFairStay(id, fid, forceAdjudicate = false) {
    const [old, suppliers, team, workers, costs] = await Promise.all([
        api('/records/accommodation/' + encodeURIComponent(id)).then((x) => x.item),
        records('supplier', { archived: 'all' }),
        records('fair_team', { fairId: fid, archived: 'all' }),
        records('worker', { archived: 'all' }),
        records('cost', { fairId: fid, archived: 'all' }),
      ]),
      hotels = suppliers.filter(
        (s) => !s.archived && (s.categories || []).some((c) => String(c).toLowerCase().includes('hotel')),
      ),
      assigned = new Set(team.map((x) => String(x.workerId))),
      selected = new Set(accommodationIds(old)),
      people = workers.filter((w) => assigned.has(String(w.id))),
      initSt = forceAdjudicate ? 'Adjudicado' : old.status || 'Em Cotação';
    modal(
      `<div class="modal-head"><div><h3>${forceAdjudicate ? 'Adjudicar / Editar Alojamento' : 'Editar Alojamento'}</h3>
        <small>Define hotel, datas, valor e adjudicação direta para o Apuramento de Custos.</small></div><button class="btn" data-close>Fechar</button></div><form id="editStayForm"
        class="form">
        <label>Hotel / Fornecedor<select id="esSupplier">${selectOptions(hotels, old.supplierId, (x) => x.name, 'Sem fornecedor')}</select></label><label>Hotel<input id="esHotel"
        value="${esc(old.hotel || '')}"></label><label>Check-in<input id="esIn" type="date" value="${esc(old.checkin || '')}"></label><label>Check-out<input id="esOut" type="date"
        value="${esc(old.checkout || '')}"></label><label>Valor Total Alojamento (€)<input id="esCost" type="number" step="0.01" min="0" value="${old.costAmount || ''}"
        placeholder="0.00"></label><label>Estado Comercial<select id="esStatus"><option value="Em Cotação"
        ${initSt !== 'Adjudicado' ? 'selected' : ''}>Em Cotação / Reserva</option><option value="Adjudicado"
        ${initSt === 'Adjudicado' ? 'selected' : ''}>✓ Adjudicado (Lançar em Custos)</option></select></label><label class="full">Pessoas<div class="bulk-list ` +
        `compact">${people
          .map(
            (w) =>
              `<label><input type="checkbox" value="${esc(w.id)}" ${selected.has(String(w.id)) ? 'checked' : ''}> <span><b>${esc(w.name)}</b>` +
              `<small>${esc(w.role || '')}</small></span></label>`,
          )
          .join('')}</div>
        </label><div class="modal-actions full"><button type="button" class="btn" id="esRooms">Mapa de quartos</button><button type="button" class="btn"
        data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#esSupplier').onchange = () => {
      const x = hotels.find((s) => String(s.id) === String($('#esSupplier').value));
      if (x) $('#esHotel').value = x.name;
    };
    $('#esRooms').onclick = () => {
      closeModal();
      openRoomPlanner(fid, id);
    };
    $('#editStayForm').onsubmit = async (e) => {
      e.preventDefault();
      if (!validateDateRange($('#esIn').value, $('#esOut').value, 'Alojamento')) return;
      const ids = $$('#editStayForm .bulk-list input:checked').map((x) => x.value),
        keep = new Set(ids.map(String)),
        rooms = accommodationRooms(old).map((r) => ({
          ...r,
          workerIds: r.workerIds.filter((w) => keep.has(String(w))),
        }));
      const costAmount = Number($('#esCost').value || 0),
        status = $('#esStatus').value,
        hotel = $('#esHotel').value.trim(),
        supplierId = $('#esSupplier').value;
      if (status === 'Adjudicado' && !(costAmount > 0))
        return toast('Indica o valor (€) para adjudicar e lançar em Custos.');
      await api('/records/accommodation/' + encodeURIComponent(id), {
        method: 'PATCH',
        json: {
          ...old,
          supplierId,
          hotel,
          checkin: $('#esIn').value,
          checkout: $('#esOut').value,
          costAmount,
          status,
          workerIds: ids,
          rooms,
        },
      });
      await syncEntityAdjudicationCost({
        fairId: fid,
        rubricKey: 'hotel',
        entityType: 'accommodation',
        entityId: id,
        supplierId,
        vendor: hotel,
        description: `Alojamento ${hotel}`,
        amount: costAmount,
        isAdjudicated: status === 'Adjudicado',
        costs,
        api,
      });
      closeModal();
      toast(
        status === 'Adjudicado' ? 'Alojamento adjudicado e sincronizado em Custos' : 'Alojamento atualizado',
      );
      openFairDetail(fid);
    };
  }
  async function openRoomPlanner(fid, stayId = '') {
    return openRoomPlannerImpl(fid, stayId, ctx, openFairDetail);
  }
  async function fairQuickPoint(fid) {
    modal(
      `<div class="modal-head"><h3>Nova Alínea / Ponto Operacional</h3><button class="btn" data-close>Fechar</button></div><form id="quickPoint" class="form">
        <label>Tipo<select id="qpType"><option value="task">Tarefa</option><option value="requirement">Requisito</option></select></label><label>Quem Trata<select id="qpHandledBy"><option ` +
        `value="Nós">Nós</option><option value="Cliente">Cliente</option></select></label><label>Data Limite / Prazo<input id="qpDue"
        type="date"></label><label class="full">Alínea / Título<input id="qpTitle" required></label><label class="full">Notas<textarea id="qpNotes" rows="2"></textarea></label>
        <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Criar</button></div></form>`,
    );
    $('#quickPoint').onsubmit = async (e) => {
      e.preventDefault();
      const type = $('#qpType').value;
      await api('/records/' + type, {
        method: 'POST',
        json: {
          fairId: fid,
          title: $('#qpTitle').value.trim(),
          handledBy: $('#qpHandledBy').value,
          due: $('#qpDue').value,
          notes: $('#qpNotes').value.trim(),
          state: type === 'task' ? 'Por fazer' : 'Por tratar',
        },
      });
      api('/automations/evaluate', { method: 'POST', json: {} }).catch(() => {});
      closeModal();
      toast('Ponto criado e sincronizado com Alertas');
      openFairDetail(fid);
    };
  }
  async function fairQuickContact(fid) {
    const sups = (await records('supplier', { archived: 'all' })).filter((x) => !x.archived);
    modal(
      `<div class="modal-head"><h3>Novo contacto</h3><button class="btn" data-close>Fechar</button></div><form id="quickContact" class="form">
        <label class="full">Fornecedor (preenche os dados)<select id="qcSupplier">${selectOptions(sups, '', (x) => x.name, '— Contacto avulso —')}</select></label><label class="full">Nome / ` +
        `Entidade<input id="qcName"
        required></label><label>Telefone<input id="qcPhone"></label><label>Email<input id="qcEmail" type="email"></label><label>Função<input id="qcRole"></label>
        <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#qcSupplier').onchange = () => {
      const x = sups.find((y) => String(y.id) === $('#qcSupplier').value);
      if (!x) return;
      $('#qcName').value = x.contact ? `${x.contact} · ${x.name}` : x.name;
      $('#qcPhone').value = x.phone || '';
      $('#qcEmail').value = x.email || '';
      $('#qcRole').value = (x.categories || []).join(', ') || 'Fornecedor';
    };
    $('#quickContact').onsubmit = async (e) => {
      e.preventDefault();
      await api('/records/contact', {
        method: 'POST',
        json: {
          fairId: fid,
          name: $('#qcName').value.trim(),
          phone: $('#qcPhone').value.trim(),
          email: $('#qcEmail').value.trim(),
          role: $('#qcRole').value.trim(),
        },
      });
      closeModal();
      toast('Contacto criado');
      openFairDetail(fid);
    };
  }
  async function fairQuickOccurrence(fid) {
    modal(
      `<div class="modal-head"><h3>Nova ocorrência</h3><button class="btn" data-close>Fechar</button></div><form id="quickOccurrence" class="form"><label>Tipo<input id="qoType"
        placeholder="Logística, Danos, Acesso..."></label><label>Data<input id="qoDate" type="date"
        value="${isoDay(new Date())}"></label><label>Severidade<select id="qoSeverity"><option>Baixa</option><option selected>Média</option><option>Alta</option></select></label><label ` +
        `class="full">Descrição<textarea id="qoDesc"
        rows="3" required></textarea></label><label class="full">Resolução<textarea id="qoResolution"
        rows="2"></textarea></label><label class="full">Anexo (opcional) · fotografia, CMR, relatório…<input id="qoFile" type="file"></label><div class="modal-actions full">
        <button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#quickOccurrence').onsubmit = async (e) => {
      e.preventDefault();
      const res = await api('/records/occurrence', {
          method: 'POST',
          json: {
            fairId: fid,
            type: $('#qoType').value.trim(),
            date: $('#qoDate').value,
            severity: $('#qoSeverity').value,
            description: $('#qoDesc').value.trim(),
            resolution: $('#qoResolution').value.trim(),
          },
        }),
        file = $('#qoFile')?.files?.[0];
      if (file && res?.item?.id)
        await uploadAttachment(file, {
          entityType: 'occurrence',
          entityId: res.item.id,
          fairId: fid,
          category: 'Ocorrência',
        });
      closeModal();
      toast(file ? 'Ocorrência e anexo registados' : 'Ocorrência registada');
      openFairDetail(fid);
    };
  }
  async function fairQuickStay(fid, o) {
    const m = await import('../sections/quick-stay.js');
    return m.openQuickStay(
      fid,
      {
        $,
        $$,
        esc,
        api,
        records,
        modal,
        closeModal,
        toast,
        selectOptions,
        validateDateRange,
        openFairDetail,
      },
      o,
    );
  }
  async function fairQuickTravel(fid, o) {
    const m = await import('../../travel-roundtrip.js');
    return m.openRoundTripTravelModal(
      fid,
      { $, $$, esc, api, records, modal, closeModal, toast, selectOptions, openFairDetail },
      o,
    );
  }
  return {
    editFairStaffingNeeds,
    editPreparationCriteria,
    deleteFairEntity,
    editFairPoint,
    editFairContact,
    editFairOccurrence,
    editFairTruck,
    editFairStay,
    openRoomPlanner,
    fairQuickPoint,
    fairQuickContact,
    fairQuickOccurrence,
    fairQuickStay,
    fairQuickTravel,
  };
}
