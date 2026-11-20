// Pedidos de proposta (RFQ): formulário, adjudicação e comparação. Só usa o `ctx` da página,
// por isso não precisa de estado partilhado com procurement-ui.js.
export function createRfqEditor(ctx) {
  const { $, $$, api, euro, esc, toast, modal, closeModal, selectOptions, records, rerender } = ctx;
  // Um erro numa ação do utilizador não pode ficar calado: mostra o aviso e deixa a janela aberta para tentar outra vez.
  const safe =
    (fn, msg) =>
    async (...a) => {
      try {
        return await fn(...a);
      } catch (err) {
        toast(`${msg}: ${err?.message || err}`);
      }
    };
  async function editRfq(id = '', fairs = [], projects = [], suppliers = []) {
    const old = id
      ? (await api('/records/rfq/' + encodeURIComponent(id))).item
      : { status: 'Aberto', supplierIds: [], quotes: {} };
    const selected = new Set((old.supplierIds || []).map(String));
    modal(
      `<div class="modal-head"><h3>${id ? 'Editar ' + 'pedido' : 'Novo ' + 'pedido'}</h3><button class="btn" data-close>Fechar</button></div>` +
        `<form id="rfqForm" class="form"><label>Feira<select id="rFair" required>${selectOptions(
          fairs,
          old.fairId,
          (x) => x.name,
        )}</select></label><label>Projeto<select id="rProject">${selectOptions(
          projects.filter((p) => !old.fairId || String(p.fairId) === String(old.fairId)),
          old.projectId,
          (x) => x.projectName || x.name,
          'Geral da Feira',
        )}</select></label><label>Serviço<input id="rService" ` +
        `value="${esc(old.service || '')}" required></label>` +
        `<label>Prazo<input id="rDue" type="date" value="${esc(old.dueDate || '')}"></label><label>Estado<select id="rStatus">${[
          'Aberto',
          'Propostas recebidas',
          'Adjudicado',
          'Fechado',
        ]
          .map((x) => `<option ${x === old.status ? 'selected' : ''}>${x}</option>`)
          .join(
            '',
          )}</select></label><label>Valor adjudicado<input id="rAwardAmount" type="number" step="0.01" ` +
        `value="${esc(old.awardedAmount || '')}"></label>` +
        `<label class="full">Descrição<textarea id="rDesc" ` +
        `rows="2">${esc(old.description || '')}</textarea></label>` +
        `<label class="full">Fornecedores<div class="person-grid" id="rfqSuppliers">${suppliers
          .filter((s) => !s.archived)
          .map(
            (s) =>
              `<div class="person-pick"><label><input type="checkbox" value="${esc(s.id)}" ${
                selected.has(String(s.id)) ? 'checked' : ''
              }> ${esc(s.name)}</label><input type="number" step="0.01" min="0" placeholder="Proposta €" ` +
              `data-quote-for="${esc(s.id)}" ` +
              `value="${esc(old.quotes?.[s.id]?.amount || '')}"></div>`,
          )
          .join('')}</div></label><label>Adjudicado a<select id="rAwardSupplier">${selectOptions(
          suppliers.filter((s) => !s.archived),
          old.awardedSupplierId,
          (x) => x.name,
          'Ainda não adjudicado',
        )}</select></label><div></div><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button>` +
        `<button class="btn primary">Guardar</button></div></form>`,
    );
    $('#rFair').onchange = () =>
      ($('#rProject').innerHTML = selectOptions(
        projects.filter((p) => String(p.fairId) === String($('#rFair').value)),
        old.projectId,
        (x) => x.projectName || x.name,
        'Geral da Feira',
      ));
    $('#rfqForm').onsubmit = safe(async (e) => {
      e.preventDefault();
      const ids = $$('#rfqSuppliers input[type=checkbox]:checked').map((x) => x.value),
        quotes = { ...old.quotes };
      ids.forEach((sid) => {
        const input = $(`[data-quote-for="${CSS.escape(sid)}"]`);
        if (input?.value)
          quotes[sid] = {
            ...(quotes[sid] || {}),
            amount: Number(input.value),
            receivedAt: quotes[sid]?.receivedAt || new Date().toISOString().slice(0, 10),
          };
      });
      let data = {
        ...old,
        fairId: $('#rFair').value,
        projectId: $('#rProject').value,
        service: $('#rService').value.trim(),
        dueDate: $('#rDue').value,
        status: $('#rStatus').value,
        description: $('#rDesc').value.trim(),
        supplierIds: ids,
        quotes,
        awardedSupplierId: $('#rAwardSupplier').value,
        awardedAmount: Number($('#rAwardAmount').value) || 0,
        updatedAt: new Date().toISOString(),
        createdAt: old.createdAt || new Date().toISOString(),
      };
      const saved = id
        ? await api('/records/rfq/' + encodeURIComponent(id), { method: 'PATCH', json: data })
        : await api('/records/rfq', { method: 'POST', json: data });
      data = saved.item;
      if (data.status === 'Adjudicado' && data.awardedSupplierId && Number(data.awardedAmount) > 0) {
        const sup = suppliers.find((s) => String(s.id) === String(data.awardedSupplierId));
        let costId = data.costId || '';
        let cost = costId ? await api('/records/cost/' + encodeURIComponent(costId)).catch(() => null) : null;
        const costData = {
          ...(cost?.item || {}),
          fairId: data.fairId,
          projectId: data.projectId || '',
          supplierId: data.awardedSupplierId,
          category: data.service || 'Outro',
          description: data.description || data.service || 'Adjudicação',
          amount: Number(data.awardedAmount) || 0,
          vendor: sup?.name || '',
          date: new Date().toISOString().slice(0, 10),
          costStage: 'Adjudicado',
          rfqId: data.id,
        };
        const cSaved =
          costId && cost?.item
            ? await api('/records/cost/' + encodeURIComponent(costId), { method: 'PATCH', json: costData })
            : await api('/records/cost', { method: 'POST', json: costData });
        costId = cSaved.item.id;
        if (costId !== data.costId) {
          data = { ...data, costId };
          await api('/records/rfq/' + encodeURIComponent(data.id), { method: 'PATCH', json: data });
        }
      }
      closeModal();
      toast('Pedido guardado');
      rerender();
    }, 'Não foi possível guardar o pedido');
  }
  async function awardRfqRecord(rfq, supplierId, amount, suppliers = []) {
    const sup = suppliers.find((s) => String(s.id) === String(supplierId));
    let data = {
      ...rfq,
      status: 'Adjudicado',
      awardedSupplierId: String(supplierId),
      awardedAmount: Number(amount) || 0,
      updatedAt: new Date().toISOString(),
    };
    let costId = data.costId || '',
      cost = costId ? await api('/records/cost/' + encodeURIComponent(costId)).catch(() => null) : null;
    const costData = {
      ...(cost?.item || {}),
      fairId: data.fairId,
      projectId: data.projectId || '',
      supplierId: data.awardedSupplierId,
      category: data.service || 'Outro',
      description: data.description || data.service || 'Adjudicação',
      amount: Number(data.awardedAmount) || 0,
      vendor: sup?.name || '',
      date: new Date().toISOString().slice(0, 10),
      costStage: 'Adjudicado',
      rfqId: data.id,
    };
    const cSaved =
      costId && cost?.item
        ? await api('/records/cost/' + encodeURIComponent(costId), { method: 'PATCH', json: costData })
        : await api('/records/cost', { method: 'POST', json: costData });
    costId = cSaved.item.id;
    data = { ...data, costId };
    return (await api('/records/rfq/' + encodeURIComponent(data.id), { method: 'PATCH', json: data })).item;
  }
  async function openRfqComparison(id, suppliers = []) {
    if (!suppliers.length) suppliers = await records('supplier', { archived: 'all' });
    let rfq = (await api('/records/rfq/' + encodeURIComponent(id))).item;
    const selected = (rfq.supplierIds || []).map(String),
      sm = new Map(suppliers.map((x) => [String(x.id), x]));
    if (!selected.length) return toast('Adiciona fornecedores ao pedido antes de comparar propostas.');
    modal(
      `<div class="modal-head"><div><h3>Comparar propostas ` +
        `· ${esc(rfq.service || 'Pedido')}</h3>` +
        `<small>Compara preço, prazo e condições. A escolha final é sempre tua.</small></div><button class="btn" data-close>Fechar</button></div>` +
        `<div class="rfq-compare-wrap"><table class="rfq-compare"><thead><tr><th>Fornecedor</th><th>Preço €</th><th>Prazo (dias)</th><th>Validade</th>` +
        `<th>Estado</th><th>Condições / notas</th><th></th></tr></thead><tbody>${selected
          .map((sid) => {
            const q = rfq.quotes?.[sid] || {},
              won = String(rfq.awardedSupplierId || '') === sid;
            return (
              `<tr class="${won ? 'won' : ''}" ` +
              `data-quote-row="${esc(sid)}"><td>` +
              `<b>${won ? '★ ' : ''}${esc(sm.get(sid)?.name || 'Fornecedor')}</b>` +
              `</td><td><input type="number" step="0.01" min="0" data-q="amount" ` +
              `value="${esc(q.amount ?? '')}"></td><td>` +
              `<input type="number" min="0" step="1" data-q="leadDays" ` +
              `value="${esc(q.leadDays ?? '')}"></td><td>` +
              `<input type="date" data-q="validityDate" value="${esc(q.validityDate || '')}"></td><td><select data-q="status">${[
                'Pendente',
                'Recebida',
                'Em análise',
                'Excluída',
              ]
                .map(
                  (x) =>
                    `<option ${
                      x === (q.status || (!q.amount ? 'Pendente' : 'Recebida')) ? 'selected' : ''
                    }>${x}</option>`,
                )
                .join('')}</select></td><td><textarea rows="2" data-q="conditions" placeholder="Condições, ` +
              `observações...">${esc(q.conditions || q.notes || '')}</textarea></td><td>` +
              `<button class="btn primary" data-award="${esc(sid)}" ${!q.amount ? 'disabled' : ''}>Adjudicar</button></td></tr>`
            );
          })
          .join(
            '',
          )}</tbody></table></div><div class="modal-actions"><button class="btn" data-close>Fechar</button>` +
        `<button class="btn primary" id="saveRfqComparison">Guardar propostas</button></div>`,
    );
    const collect = () => {
      const quotes = { ...(rfq.quotes || {}) };
      $$('[data-quote-row]').forEach((row) => {
        const sid = row.dataset.quoteRow,
          q = quotes[sid] || {};
        quotes[sid] = {
          ...q,
          amount: Number(row.querySelector('[data-q=amount]').value) || 0,
          leadDays: Number(row.querySelector('[data-q=leadDays]').value) || 0,
          validityDate: row.querySelector('[data-q=validityDate]').value,
          status: row.querySelector('[data-q=status]').value,
          conditions: row.querySelector('[data-q=conditions]').value.trim(),
          receivedAt:
            q.receivedAt ||
            (Number(row.querySelector('[data-q=amount]').value) > 0
              ? new Date().toISOString().slice(0, 10)
              : ''),
        };
      });
      return quotes;
    };
    $('#saveRfqComparison').onclick = safe(async () => {
      rfq = (
        await api('/records/rfq/' + encodeURIComponent(id), {
          method: 'PATCH',
          json: {
            ...rfq,
            quotes: collect(),
            status: rfq.status === 'Aberto' ? 'Propostas recebidas' : rfq.status,
            updatedAt: new Date().toISOString(),
          },
        })
      ).item;
      closeModal();
      toast('Propostas guardadas');
      rerender();
    }, 'Não foi possível guardar as propostas');
    $$('[data-award]').forEach(
      (b) =>
        (b.onclick = safe(async () => {
          const quotes = collect(),
            q = quotes[b.dataset.award],
            amount = Number(q?.amount) || 0;
          if (!amount) return toast('Regista primeiro o valor da proposta.');
          if (
            !confirm(
              `Adjudicar a ${sm.get(String(b.dataset.award))?.name || 'este fornecedor'} por ${euro(amount)}?`,
            )
          )
            return;
          rfq = (
            await api('/records/rfq/' + encodeURIComponent(id), { method: 'PATCH', json: { ...rfq, quotes } })
          ).item;
          await awardRfqRecord(rfq, b.dataset.award, amount, suppliers);
          closeModal();
          toast('Pedido adjudicado');
          rerender();
        }, 'Não foi possível adjudicar')),
    );
  }
  return { editRfq, awardRfqRecord, openRfqComparison };
}
