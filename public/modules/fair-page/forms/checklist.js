export function createChecklistForms(ctx, h) {
  const { $, esc, toast, api, modal, closeModal } = ctx;
  const openFairDetail = (...args) => h.openFairDetail(...args);
  async function fairQuickChecklist(fid, id = '') {
    const old = id
      ? (await api('/records/fair_checklist/' + encodeURIComponent(id))).item
      : {
          stage: 'Carga Armazém',
          category: 'Ferramentas',
          title: '',
          quantity: '',
          notes: '',
          checked: false,
        };
    const stages = [
      'Carga Armazém',
      'Descarga Recinto',
      'Montagem',
      'Desmontagem',
      'Retorno Armazém',
      'Geral',
    ];
    const categories = [
      'Ferramentas',
      'Ferragens',
      'EPIs',
      'Eletricidade',
      'Iluminação',
      'Acessos',
      'Embalagem',
      'Documentação',
      'Logística',
      'Acabamentos',
      'Limpeza',
      'Inventário',
      'Outro',
    ];
    modal(`<div class="modal-head"><h3>${id ? 'Editar item de checklist' : 'Novo item de checklist'}</h3><button class="btn" data-close>Fechar</button></div><form id="quickChecklistForm" class="form">
    <label>Fase<select id="qckStage">${stages.map((s) => `<option ${s === old.stage ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label>Categoria<select id="qckCategory">${categories.map((c) => `<option ${c === old.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <label class="full">Descrição do material / equipamento<input id="qckTitle" value="${esc(old.title || '')}" placeholder="Ex: Mala de berbequins a bateria" required></label>
    <label>Quantidade / Volumes<input id="qckQty" value="${esc(old.quantity || '')}" placeholder="Ex: 2 caixas, 100 un"></label>
    <label>Estado da conferência<select id="qckChecked"><option value="0" ${!old.checked ? 'selected' : ''}>Pendente</option><option value="1"
      ${old.checked ? 'selected' : ''}>Verificado / Carregado</option></select></label>
    <label class="full">Notas / Localização no camião<textarea id="qckNotes" rows="2" placeholder="Ex: Carregado na frente do camião">${esc(old.notes || '')}</textarea></label>
    <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div>
  </form>`);
    $('#quickChecklistForm').onsubmit = async (e) => {
      e.preventDefault();
      const isChecked = $('#qckChecked').value === '1';
      const payload = {
        ...old,
        fairId: fid,
        stage: $('#qckStage').value,
        category: $('#qckCategory').value,
        title: $('#qckTitle').value.trim(),
        quantity: $('#qckQty').value.trim(),
        checked: isChecked,
        checkedAt: isChecked ? old.checkedAt || new Date().toISOString() : '',
        notes: $('#qckNotes').value.trim(),
      };
      if (id) {
        await api('/records/fair_checklist/' + encodeURIComponent(id), { method: 'PATCH', json: payload });
        toast('Item atualizado');
      } else {
        await api('/records/fair_checklist', { method: 'POST', json: payload });
        toast('Item adicionado à checklist');
      }
      closeModal();
      openFairDetail(fid);
    };
  }
  async function fairLoadChecklistTemplate(fid) {
    if (!confirm('Carregar a checklist modelo de logística (15 itens padrão para transporte e montagem)?'))
      return;
    const items = [
      {
        stage: 'Carga Armazém',
        category: 'Ferramentas',
        title: 'Caixas de ferramentas gerais e berbequins a bateria carregados',
        quantity: '2 malas',
      },
      {
        stage: 'Carga Armazém',
        category: 'Ferragens',
        title: 'Malas de parafusaria, buchas, suportes e fixações de stand',
        quantity: '1 kit',
      },
      {
        stage: 'Carga Armazém',
        category: 'EPIs',
        title: 'EPIs completos (calçado biqueira de aço, coletes e luvas)',
        quantity: 'Qtd equipa',
      },
      {
        stage: 'Carga Armazém',
        category: 'Ferramentas',
        title: 'Níveis, lasers de alinhamento e fitas métricas',
        quantity: '1 kit',
      },
      {
        stage: 'Carga Armazém',
        category: 'Eletricidade',
        title: 'Quadros de obra, extensões elétricas 230V e adaptadores de tomada',
        quantity: '1 conjunto',
      },
      {
        stage: 'Carga Armazém',
        category: 'Iluminação',
        title: 'Focos, calhas de iluminação e lâmpadas de substituição',
        quantity: 'Cfe. projeto',
      },
      {
        stage: 'Carga Armazém',
        category: 'Acessos',
        title: 'Escadotes de alumínio inspecionados e certificados',
        quantity: '2 un',
      },
      {
        stage: 'Carga Armazém',
        category: 'Embalagem',
        title: 'Mantas de proteção, filme estirável e fita adesiva de embalagem',
        quantity: '1 lote',
      },
      {
        stage: 'Descarga Recinto',
        category: 'Documentação',
        title: 'Passes de acesso de viatura, crachás e credenciais de montador',
        quantity: 'P/ equipa',
      },
      {
        stage: 'Descarga Recinto',
        category: 'Logística',
        title: 'Conferência de volumes e estruturas descarregadas vs guia de transporte',
        quantity: '100%',
      },
      {
        stage: 'Descarga Recinto',
        category: 'Eletricidade',
        title: 'Localização e teste do quadro/ponto de fornecimento elétrico do recinto',
        quantity: '1 ponto',
      },
      {
        stage: 'Montagem',
        category: 'Acabamentos',
        title: 'Kit de pintura e retoques (tintas, trinchas, rolos e espátulas)',
        quantity: '1 kit',
      },
      {
        stage: 'Montagem',
        category: 'Limpeza',
        title: 'Aspirador industrial, panos e produtos de limpeza para entrega do stand',
        quantity: '1 kit',
      },
      {
        stage: 'Desmontagem',
        category: 'Logística',
        title: 'Paletes e materiais de proteção para embalamento de retorno',
        quantity: '1 lote',
      },
      {
        stage: 'Desmontagem',
        category: 'Inventário',
        title: 'Conferência completa de ferramentas e máquinas antes de fechar o camião',
        quantity: '100%',
      },
    ];
    for (const it of items) {
      await api('/records/fair_checklist', { method: 'POST', json: { ...it, fairId: fid, checked: false } });
    }
    toast('Checklist padrão carregada com sucesso');
    openFairDetail(fid);
  }
  return { fairQuickChecklist, fairLoadChecklistTemplate };
}
