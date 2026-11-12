const __pl=(n,s,p)=>`${n} ${Number(n)===1?s:p}`;
// Stand Logistics — Módulo Especial Quality Impact
// Alinhado a 100% com o Template Oficial da Empresa (Capa Unificada com Tarefas/Alertas, Custos Editáveis nas 8 Rubricas, Adjudicação Direta, Entrega Processo, Propostas)

export const QI_COST_RUBRICS = [
  { id: 'trucks', label: 'Camiões', hint: 'Frete internacional/nacional, 13.6 LDM ou grupagem' },
  { id: 'forklift', label: 'Empilhador', hint: 'Carga, descarga e maquinaria de pavilhão' },
  { id: 'storage', label: 'Armazenamento', hint: 'Armazenamento de embalagens e vazios (empties) no recinto' },
  { id: 'anticipation', label: 'Antecipações', hint: 'Taxas de antecipação e horários especiais do recinto' },
  { id: 'pallet_lift', label: 'Porta Paletes Elétrico / Manual Lift', short: 'Porta-Paletes', hint: 'Aluguer e transporte de porta-paletes e manual lift' },
  { id: 'hotel', label: 'Hotel', hint: 'Estadia da equipa de montagem, gráficos e desmontagem' },
  { id: 'mobility', label: 'Despesas de Mobilidade', short: 'Mobilidade', hint: 'Rent a Car, Uber, combustíveis, portagens e táxis' },
  { id: 'flights', label: 'Viagens', hint: 'Voos da equipa e direção' }
];

export const QI_DEFAULT_ADDRESS = {
  company: 'Quality Impact LDA',
  facility: 'Instalações de Lousada',
  address: 'Rua da Indústria nº 192, PAV 7/8, 4620-025 Pias Lousada, Portugal',
  phone: '+351 255 815 384/385',
  email: 'geral@qualityimpact.pt',
  nif: 'PT508538009',
  loadingCutoffTime: '16:00'
};

export const QI_CAPA_GROUPS = [
  'Documentação',
  'Camiões & Logística',
  'Requisições do Recinto',
  'Equipamentos',
  'Passes & Acessos',
  'Outros Pontos Operacionais'
];

export const QI_CAPA_ITEMS = [
  // 1. Documentação
  { id: 'doc_forms', group: 'Documentação', label: 'Formulários da Feira submetidos' },
  { id: 'doc_anticipation', group: 'Documentação', label: 'Pedido de Antecipação de montagem aprovado' },
  // 2. Camiões
  { id: 'truck_contract', group: 'Camiões & Logística', label: 'Contratação e adjudicação de Camião efetuada' },
  { id: 'truck_load_factory', group: 'Camiões & Logística', label: 'Carga nas instalações de Lousada (até às 16h / Lacrado)' },
  { id: 'truck_unload_fair', group: 'Camiões & Logística', label: 'Descarga do camião no pavilhão da feira' },
  { id: 'truck_reload_fair', group: 'Camiões & Logística', label: 'Carregamento do camião no final da desmontagem' },
  { id: 'truck_unload_factory', group: 'Camiões & Logística', label: 'Descarga de retorno nas instalações de Lousada' },
  // 3. Requisições de Recinto
  { id: 'req_forklift', group: 'Requisições do Recinto', label: 'Requisição de Empilhador no pavilhão' },
  { id: 'req_storage', group: 'Requisições do Recinto', label: 'Requisição de Armazenamento de Vazios / Caixas' },
  { id: 'req_electric', group: 'Requisições do Recinto', label: 'Requisição de Eletricidade e Quadro elétrico' },
  { id: 'req_rigging', group: 'Requisições do Recinto', label: 'Requisição de Pontos de Suspensão / Rigging' },
  // 4. Equipamentos
  { id: 'eq_rent_lift', group: 'Equipamentos', label: 'Aluguer do manual lift / porta-paletes elétrico' },
  { id: 'eq_pickup_lift', group: 'Equipamentos', label: 'Levantamento do manual lift no local' },
  { id: 'eq_return_lift', group: 'Equipamentos', label: 'Devolução do manual lift' },
  // 5. Passes & Acessos
  { id: 'pass_truck_build', group: 'Passes & Acessos', label: 'Passe de Camião — Montagem' },
  { id: 'pass_truck_dis', group: 'Passes & Acessos', label: 'Passe de Camião — Desmontagem' },
  { id: 'pass_parking', group: 'Passes & Acessos', label: 'Cartões / Passes de Estacionamento' },
  { id: 'pass_team_build', group: 'Passes & Acessos', label: 'Credenciais de Equipa — Montagem / Desmontagem' },
  { id: 'pass_team_expo', group: 'Passes & Acessos', label: 'Passes de Expositor — Feira' }
];

// Constrói a lista unificada de alíneas da Capa + Tarefas + Requisitos
export function buildUnifiedCapaModel(fair = {}, tasks = [], requirements = []) {
  const removedIds = new Set(Array.isArray(fair.removedCapaIds) ? fair.removedCapaIds : []);
  const usedTaskIds = new Set();
  const usedReqIds = new Set();
  const rows = [];

  for (const def of QI_CAPA_ITEMS) {
    if (removedIds.has(def.id)) continue;
    const t = (tasks || []).find(x => !x.archived && (x.qiCapaId === def.id || x.title === def.label));
    if (t) usedTaskIds.add(String(t.id));
    rows.push({
      key: t ? `task:${t.id}` : `def:${def.id}`,
      qiCapaId: def.id,
      recordType: 'task',
      recordId: t?.id || '',
      group: t?.group || def.group,
      label: t?.title || def.label,
      state: t?.state || 'Por fazer',
      handledBy: t?.handledBy || 'Nós',
      due: t?.due || '',
      notes: t?.notes || '',
      completed: t?.state === 'Concluído'
    });
  }

  for (const t of (tasks || []).filter(x => !x.archived && !usedTaskIds.has(String(x.id)))) {
    rows.push({
      key: `task:${t.id}`,
      qiCapaId: t.qiCapaId || '',
      recordType: 'task',
      recordId: t.id,
      group: t.group || 'Outros Pontos Operacionais',
      label: t.title || 'Tarefa',
      state: t.state || 'Por fazer',
      handledBy: t.handledBy || 'Nós',
      due: t.due || '',
      notes: t.notes || '',
      completed: t.state === 'Concluído'
    });
  }

  for (const r of (requirements || []).filter(x => !x.archived && !usedReqIds.has(String(x.id)))) {
    rows.push({
      key: `requirement:${r.id}`,
      qiCapaId: '',
      recordType: 'requirement',
      recordId: r.id,
      group: r.group || 'Requisições do Recinto',
      label: r.title || 'Requisito',
      state: r.state || 'Por tratar',
      handledBy: r.handledBy || 'Nós',
      due: r.due || '',
      notes: r.notes || '',
      completed: r.state === 'Concluído'
    });
  }

  return rows;
}

// Guarda diretamente o valor Orçamentado ou Gasto/Adjudicado de uma das 8 Rubricas Oficiais na página da Feira
// (aceita também rubricLabel / budgets / costs, que é como a ficha da Feira a chama)
export async function saveDirectRubricAmount({ fairId, rubric, rubricLabel, kind = 'budget', amount = 0, existingRecords, budgets = [], costs = [], api }) {
  rubric = rubric || rubricLabel;
  if (!rubric) throw new Error('rubric_required');
  const num = Math.max(0, Number(amount) || 0);
  const type = kind === 'budget' ? 'budget' : 'cost';
  const pool = existingRecords || (kind === 'budget' ? budgets : costs) || [];
  const matches = pool.filter(x => !x.archived && String(x.fairId ?? fairId) === String(fairId) && String(x.category || x.rubric || '').trim() === rubric);
  // Só o registo "direto" é editado; custos ligados a camiões/hotéis/viagens e linhas por stand nunca são reescritos.
  const directRec = matches.find(x => x.isDirectRubricEntry) || null;
  const othersSum = matches.filter(x => x !== directRec).reduce((s, x) => s + Number(x.amount || 0), 0);
  const targetVal = Math.max(0, Math.round((num - othersSum) * 100) / 100);

  if (directRec) {
    await api(`/records/${type}/${encodeURIComponent(directRec.id)}`, {
      method: 'PATCH',
      json: { ...directRec, category: rubric, amount: targetVal, isDirectRubricEntry: true }
    });
  } else if (targetVal > 0) {
    await api(`/records/${type}`, {
      method: 'POST',
      json: {
        fairId,
        category: rubric,
        description: `${rubric} (Apuramento Direto)`,
        costStage: kind === 'budget' ? undefined : 'Adjudicado',
        amount: targetVal,
        date: new Date().toISOString().slice(0, 10),
        isDirectRubricEntry: true
      }
    });
  }
}

// Adjudica diretamente um Transporte (Camião / Cotação), Alojamento (Hotel) ou Viagem sincronizando com o Apuramento de Custos
export async function syncEntityAdjudicationCost(opts = {}) {
  const {
    fairId,
    rubric,
    rubricKey,
    sourceType,
    entityType,
    sourceId,
    entityId,
    description,
    supplierId = '',
    vendor = '',
    amount = 0,
    adjudicated,
    isAdjudicated,
    costs = [],
    api
  } = opts;
  const RUBRIC_MAP = {
    trucks: 'Camiões',
    forklift: 'Empilhador',
    storage: 'Armazenamento',
    anticipation: 'Antecipações',
    pallet_lift: 'Porta Paletes Elétrico / Manual Lift',
    hotel: 'Hotel',
    mobility: 'Despesas de Mobilidade',
    flights: 'Viagens',
    travel: 'Viagens'
  };
  const resolvedRubric = RUBRIC_MAP[rubricKey || rubric] || QI_COST_RUBRICS.find(r => r.id === (rubricKey || rubric))?.label || rubric || rubricKey || 'Camiões';
  const resolvedType = entityType || sourceType || 'entity';
  const resolvedId = String(entityId ?? sourceId ?? '');
  const isAdj = isAdjudicated !== undefined ? !!isAdjudicated : (adjudicated !== undefined ? !!adjudicated : true);
  const num = Math.max(0, Number(amount) || 0);

  if (resolvedType === 'freight_quote' && isAdj) {
    const staleQuotes = (costs || []).filter(c => !c.archived && String(c.fairId) === String(fairId) && c.linkedEntityType === 'freight_quote' && String(c.linkedEntityId) !== resolvedId);
    for (const st of staleQuotes) {
      await api('/records/cost/' + encodeURIComponent(st.id), { method: 'DELETE' }).catch(() => {});
    }
  }

  const existing = (costs || []).find(c => !c.archived && c.linkedEntityType === resolvedType && String(c.linkedEntityId) === resolvedId);
  if (!isAdj || num <= 0) {
    if (existing) {
      await api('/records/cost/' + encodeURIComponent(existing.id), { method: 'DELETE' });
    }
    return null;
  }
  const payload = {
    ...(existing || {}),
    fairId,
    category: resolvedRubric,
    costStage: 'Adjudicado',
    description: description || `${resolvedRubric} Adjudicado`,
    supplierId: supplierId || '',
    vendor: vendor || '',
    amount: num,
    date: existing?.date || new Date().toISOString().slice(0, 10),
    linkedEntityType: resolvedType,
    linkedEntityId: resolvedId
  };
  const saved = existing?.id
    ? await api('/records/cost/' + encodeURIComponent(existing.id), { method: 'PATCH', json: payload })
    : await api('/records/cost', { method: 'POST', json: payload });
  if (resolvedType === 'truck' || resolvedType === 'freight_quote') {
    await completeCapaItem({ fairId, capaId: 'truck_contract', api }).catch(() => {});
    if (!existing) await ensurePlateReminder({ fairId, vendor, api }).catch(() => {});
  }
  return saved;
}

// Depois de adjudicar um camião: tarefa para pedir matrícula e contacto do motorista (uma por transportador), prazo daqui a 2 dias.
export function plateReminderTitle(vendor = '') {
  return `Pedir matrícula do reboque e contacto do motorista${vendor ? ` — ${vendor}` : ''}`;
}
export async function ensurePlateReminder({ fairId, vendor = '', api, today = new Date() }) {
  if (!fairId) return null;
  const title = plateReminderTitle(vendor);
  const res = await api('/records/task?fairId=' + encodeURIComponent(fairId));
  if ((res?.items || []).some(t => !t.archived && t.title === title)) return null;
  const due = new Date(today.getTime() + 2 * 86400000).toISOString().slice(0, 10);
  return api('/records/task', { method: 'POST', json: { fairId, group: 'Transportes', title, handledBy: 'Nós', state: 'Por fazer', due, notes: 'Criada automaticamente ao adjudicar o transporte.' } });
}

// Marca uma alínea-padrão da Capa como Concluída (cria a tarefa se ainda não existir); respeita 'Concluído' e 'Não aplicável'
export async function completeCapaItem({ fairId, capaId, api }) {
  const def = QI_CAPA_ITEMS.find(x => x.id === capaId);
  if (!def || !fairId) return null;
  const tasks = (await api('/records/task?fairId=' + encodeURIComponent(fairId)))?.items || [];
  const t = tasks.find(x => !x.archived && (x.qiCapaId === def.id || x.title === def.label));
  if (t && ['Concluído', 'Não aplicável'].includes(t.state)) return t;
  const done = { state: 'Concluído', completedAt: new Date().toISOString(), qiCapaId: def.id };
  if (t) return api('/records/task/' + encodeURIComponent(t.id), { method: 'PATCH', json: { ...t, ...done } });
  return api('/records/task', { method: 'POST', json: { fairId, group: def.group, title: def.label, handledBy: 'Nós', due: '', notes: '', ...done } });
}

// Minuta de Adjudicação de Transporte Formal com Regras Irrevogáveis
export function generateTransportAdjudicationEmail({ fair = {}, truck = {}, quote = {}, exportAddress = '' } = {}) {
  const fairName = fair.name || 'Feira';
  const fairVenue = [fair.venue, fair.city, fair.country].filter(Boolean).join(' · ');
  const venueAddress = fair.address || fairVenue || 'Recinto da Feira';
  const factoryAddress = exportAddress || QI_DEFAULT_ADDRESS.address;
  const priceVal = quote.price || truck.costAmount || '';

  return `Assunto: ${adjudicationEmailSubject(fair)}

Exmos. Senhores,

Vimos por este meio confirmar a adjudicação do serviço de transporte para a Feira "${fairName}", com os seguintes dados e requisitos operacionais:

1. Dados do serviço:
• Evento: ${fairName}
• Tipo de Transporte: ${truck.type || '1 Camião Completo (13.6 LDM)'}
• Matrícula / Viatura: ${truck.plate || 'A indicar'}
• Data de Carga: ${truck.date || 'A definir'}
• Data Prevista de Descarga: ${truck.arrivalDate || fair.buildStart?.slice(0,10) || 'A definir'}
• Valor Acordado: ${priceVal ? `${priceVal} €` : 'Conforme cotação adjudicada'}

2. Moradas:
• Morada de Carga (Fábrica):
  ${factoryAddress}
• Morada de Descarga (Recinto da Feira):
  ${venueAddress}

3. Notas e condições obrigatórias:
${ADJUDICATION_NOTES.map((n, i) => `${i + 1}. ${n}`).join('\n')}

Agradecemos a confirmação por esta via com indicação dos contactos do motorista e matrícula do reboque assim que possível.

${String(readEmailSignature()).split(/\n-{3,}\n/)[0].trim()}`;
}

// Folha de Entrega de Processo em A4 para Assinatura dos Montadores
export function generateProcessDeliverySheetHtml({ fair = {}, team = [], workers = [] } = {}) {
  const wm = new Map(workers.map(w => [String(w.id), w]));
  const teamList = team.map(t => ({
    name: wm.get(String(t.workerId))?.name || 'Trabalhador',
    role: t.role || wm.get(String(t.workerId))?.role || 'Montador'
  })).sort((a, b) => a.name.localeCompare(b.name, 'pt'));

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Entrega de Processo — ${fair.name || 'Feira'}</title>
  <style>
    @page { size: A4 portrait; margin: 18mm 15mm; }
    body { font: 12px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; padding: 20px; }
    .header { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
    .brand { font-size: 11px; font-weight: 800; letter-spacing: 0.15em; color: #475569; text-transform: uppercase; }
    .title { font-size: 20px; font-weight: 800; margin: 4px 0 0; color: #0f172a; }
    .fair-info { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; font-size: 13px; }
    .table { width: 100%; border-collapse: collapse; margin-top: 15px; }
    .table th, .table td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: left; }
    .table th { background: #0f172a; color: #fff; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
    .table tr:nth-child(even) { background: #f8fafc; }
    .sign-col { width: 180px; text-align: center; }
    .sign-box { height: 32px; border-bottom: 1px dashed #94a3b8; }
    .notes-box { margin-top: 30px; border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px; min-height: 80px; background: #fff; }
    .notes-box b { font-size: 11px; text-transform: uppercase; color: #475569; display: block; margin-bottom: 6px; }
    .footer { margin-top: 40px; font-size: 10px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 10px; }
    @media print { body { padding: 0; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:20px;display:flex;justify-content:flex-end">
    <button style="padding:10px 20px;background:#0f172a;color:#fff;border:none;border-radius:6px;font-weight:700;cursor:pointer">🖨️ Imprimir Folha de Entrega (A4)</button>
  </div>

  <div class="header">
    <div>
      <div class="brand">${QI_DEFAULT_ADDRESS.company} — GESTÃO OPERACIONAL</div>
      <div class="title">FOLHA DE ENTREGA DE PROCESSO DA FEIRA</div>
    </div>
    <div style="text-align:right">
      <div style="font-weight:700;font-size:13px">${new Date().toLocaleDateString('pt-PT')}</div>
      <small style="color:#64748b">Controlo de Saída de Obra</small>
    </div>
  </div>

  <div class="fair-info">
    <b>FEIRA:</b> ${fair.name || '—'}<br>
    <b>LOCAL:</b> ${[fair.venue, fair.city, fair.country].filter(Boolean).join(' · ')}<br>
    <b>PERÍODO OPERACIONAL:</b> ${fair.buildStart ? new Date(fair.buildStart).toLocaleDateString('pt-PT') : '—'} até ${fair.dismantleEnd ? new Date(fair.dismantleEnd).toLocaleDateString('pt-PT') : '—'}
  </div>

  <p style="font-size:12px;color:#334155;margin:10px 0">
    Os colaboradores abaixo indicados confirmam por este meio a receção do dossiê da feira, plantas de stand, credenciais e instruções operacionais:
  </p>

  <table class="table">
    <thead>
      <tr>
        <th style="width:40px">#</th>
        <th>Nome do Colaborador</th>
        <th style="width:140px">Função / Equipa</th>
        <th class="sign-col">Data</th>
        <th class="sign-col">Rubrica / Assinatura</th>
      </tr>
    </thead>
    <tbody>
      ${teamList.map((tm, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><b>${tm.name}</b></td>
          <td>${tm.role}</td>
          <td></td>
          <td><div class="sign-box"></div></td>
        </tr>
      `).join('') || Array.from({ length: 8 }, (_, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td></td>
          <td><div class="sign-box"></div></td>
        </tr>
      `).join('')}
    </tbody>
  </table>

  <div class="notes-box">
    <b>Notas / Observações Operacionais:</b>
  </div>

  <div class="footer">
    ${QI_DEFAULT_ADDRESS.company} · ${QI_DEFAULT_ADDRESS.address} · Tel: ${QI_DEFAULT_ADDRESS.phone}
  </div>
</body>
</html>`;
}

// Proposta Formal de Orçamento de Stand ao Cliente (Quality Impact Standard) — em português ou inglês
const QI_PROPOSAL_TEXT = {
  pt: {
    locale: 'pt-PT', title: 'Proposta de Orçamento', heading: 'PROPOSTA DE ORÇAMENTO', date: 'Data', client: 'Cliente', fair: 'Feira / Evento',
    stand: 'Stand / Projeto', location: 'Local', sqm: 'm²', greeting: 'Exmos. Senhores,',
    intro: 'Em primeiro lugar, agradecemos a confiança depositada na nossa empresa para orçamentar este projeto. Apresentamos a nossa melhor proposta de orçamento, de acordo com as especificações fornecidas:',
    total: 'Valor Total da Proposta', terms: 'Condições de Pagamento:',
    termLines: ['<b>50%</b> — Na adjudicação / confirmação da encomenda.', '<b>50%</b> — Na entrega / conclusão da montagem no local.'],
    included: 'Serviços Incluídos:',
    includedItems: ['Construção do stand e elementos de carpintaria.', 'Montagem e Desmontagem completas no local.', 'Gráficos — impressão de imagens e aplicação de sinalética.', 'Instalação elétrica e iluminação por spots conforme especificado.', 'Toda a documentação exigida pela organização da feira, tratada diretamente pela Quality Impact.'],
    excluded: 'Serviços Não Incluídos:',
    excludedItems: ['Taxas da organização, consumo elétrico, submissão de aprovações de projeto e requisições de eletricidade ou equivalentes.', 'Taxas de rigging da organização, pontos de suspensão, Garibaldis, motores ou talhas manuais.', 'Equipamento audiovisual, plantas e elementos decorativos (orçamentados a pedido).', 'Certificado de estabilidade estrutural do stand (se exigido pelo recinto).'],
    accept: 'Em caso de aceitação, solicitamos o envio da confirmação assinada para', closing: 'Ficamos ao dispor para qualquer esclarecimento adicional.', print: '🖨️ Imprimir / Guardar PDF'
  },
  en: {
    locale: 'en-GB', title: 'Budget Proposal', heading: 'BUDGET PROPOSAL', date: 'Date', client: 'Client', fair: 'Fair / Event',
    stand: 'Stand / Project', location: 'Location', sqm: 'sqm', greeting: 'Dear Sirs,',
    intro: 'First of all, thank you for trusting us to quote for this project. We hereby submit our best budget proposal according to the specifications provided:',
    total: 'Total Proposal Value', terms: 'Terms of Payment:',
    termLines: ['<b>50%</b> — Upon adjudication / confirmation of order.', '<b>50%</b> — Upon delivery / handover on-site.'],
    included: 'Included Services:',
    includedItems: ['Stand construction and carpentry elements.', 'Stand Setup and complete Dismantling on-site.', 'Graphic — print images and signage application.', 'Electrical Installation and spot lighting as specified.', 'All documentation required by the fair organizer managed directly by Quality Impact.'],
    excluded: 'Services Not Included:',
    excludedItems: ['Organizer rates, electrical consumption, submission of project approvals and requisitions for electricity or equivalent.', 'Organizer rigging rates, suspension points, Garibaldis, Motor Hoists or Manual Hoists.', 'Audiovisual equipment, plants and decorative items (quoted upon request).', 'Stand stability structural engineering certificate (if required by venue).'],
    accept: 'In case of acceptance, please send the signed confirmation to', closing: 'We remain at your disposal for any clarifications needed.', print: '🖨️ Print / Save PDF'
  }
};

const escProposal = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

export function generateStandProposalHtml({ fair = {}, project = {}, lang = 'pt' } = {}) {
  const T = QI_PROPOSAL_TEXT[lang] || QI_PROPOSAL_TEXT.pt;
  const e = escProposal;
  const proposalYear = new Date().getFullYear();
  const projectName = project.projectName || project.name || 'Stand';
  const clientName = project.client || T.client;
  const standSize = project.standSize || project.area || '—';
  const fairName = fair.name || T.fair;
  const price = project.budget ? `${Number(project.budget).toLocaleString('pt-PT', { minimumFractionDigits: 2 })} €` : '— €';
  const list = items => items.map((x, i) => `<li>${i + 1}. ${e(x)}</li>`).join('\n    ');

  return `<!doctype html>
<html lang="${lang === 'en' ? 'en' : 'pt'}">
<head>
  <meta charset="utf-8">
  <title>${T.title} — ${e(projectName)} — ${e(fairName)}</title>
  <style>
    @page { size: A4 portrait; margin: 20mm; }
    body { font: 12.5px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; color: #1e293b; margin: 0; padding: 24px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px; }
    .company-title { font-size: 22px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; }
    .company-sub { font-size: 11px; color: #64748b; margin-top: 4px; }
    .proposal-meta { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .proposal-meta div span { font-size: 10.5px; text-transform: uppercase; color: #64748b; font-weight: 700; display: block; }
    .proposal-meta div b { font-size: 13px; color: #0f172a; }
    .h2-title { font-size: 14px; font-weight: 800; text-transform: uppercase; color: #0f172a; margin: 20px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .services-list { list-style: none; padding-left: 0; margin: 0; }
    .services-list li { padding: 4px 0 4px 22px; position: relative; font-size: 12.5px; }
    .services-list.inc li::before { content: "✓"; position: absolute; left: 0; color: #16a34a; font-weight: 800; }
    .services-list.exc li::before { content: "✕"; position: absolute; left: 0; color: #dc2626; font-weight: 800; }
    .value-box { background: #0f172a; color: #fff; padding: 18px 24px; border-radius: 8px; margin: 24px 0; display: flex; justify-content: space-between; align-items: center; }
    .value-box span { font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; }
    .value-box strong { font-size: 24px; font-weight: 800; }
    .payment-terms { background: #f1f5f9; padding: 12px 18px; border-radius: 6px; font-size: 12px; margin-bottom: 24px; }
    .footer { font-size: 10.5px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 14px; margin-top: 40px; }
    @media print { body { padding: 0; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:20px;display:flex;justify-content:flex-end">
    <button style="padding:10px 20px;background:#0f172a;color:#fff;border:none;border-radius:6px;font-weight:700;cursor:pointer">${T.print}</button>
  </div>

  <div class="header">
    <div>
      <div class="company-title">${QI_DEFAULT_ADDRESS.company}</div>
      <div class="company-sub">${QI_DEFAULT_ADDRESS.address}</div>
      <div class="company-sub">Tel: ${QI_DEFAULT_ADDRESS.phone} | Email: ${QI_DEFAULT_ADDRESS.email} | NIF: ${QI_DEFAULT_ADDRESS.nif}</div>
    </div>
    <div style="text-align:right">
      <div style="font-size:16px;font-weight:800;color:#0f172a">${T.heading} / ${proposalYear}</div>
      <small style="color:#64748b">${T.date}: ${new Date().toLocaleDateString(T.locale)}</small>
    </div>
  </div>

  <div class="proposal-meta">
    <div><span>${T.client}</span><b>${e(clientName)}</b></div>
    <div><span>${T.fair}</span><b>${e(fairName)}</b></div>
    <div><span>${T.stand}</span><b>${e(projectName)} ${standSize !== '—' ? `(${e(standSize)} ${T.sqm})` : ''}</b></div>
    <div><span>${T.location}</span><b>${e([fair.venue, fair.city, fair.country].filter(Boolean).join(' · '))}</b></div>
  </div>

  <p>${T.greeting}</p>
  <p>${T.intro}</p>

  <div class="value-box">
    <span>${e(projectName)} — ${T.total}</span>
    <strong>${price}</strong>
  </div>

  <div class="payment-terms">
    <b>${T.terms}</b><br>
    ${T.termLines.map(x => `• ${x}`).join('<br>\n    ')}
  </div>

  <div class="h2-title">${T.included}</div>
  <ul class="services-list inc">
    ${list(T.includedItems)}
  </ul>

  <div class="h2-title" style="margin-top:20px">${T.excluded}</div>
  <ul class="services-list exc">
    ${list(T.excludedItems)}
  </ul>

  <p style="margin-top:24px">${T.accept} <b>${QI_DEFAULT_ADDRESS.email}</b>.</p>
  <p>${T.closing}</p>

  <div class="footer">
    ${QI_DEFAULT_ADDRESS.company} · ${QI_DEFAULT_ADDRESS.address} · NIF: ${QI_DEFAULT_ADDRESS.nif}
  </div>
</body>
</html>`;
}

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
    const activeItems = items.filter(x => x.state !== 'Não aplicável');
    const completedCount = activeItems.filter(x => x.state === 'Concluído').length;
    const groups = [...new Set([...QI_CAPA_GROUPS, ...items.map(x => x.group)])];

    modal(`<div class="modal-head" style="background:#0f172a;color:#fff;border-bottom:none">
      <div>
        <h3 style="color:#fff">📋 Capa da Feira · Requisitos & Tarefas Operacionais</h3>
        <small style="color:#cbd5e1">${esc(fair.name || 'Feira')} · ${completedCount}/${activeItems.length} concluídos · Alíneas com Data Limite sincronizam com 🔔 Alertas e ⚡ Hoje</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>

    <div style="background:#f8fafc;padding:12px 18px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button type="button" class="btn primary" id="qiAddCapaItemBtn">+ Adicionar Alínea / Ponto</button>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button type="button" class="btn" id="qiPrintCapaBtn">🖨️ Imprimir Capa</button>
        <button type="button" class="btn" id="qiExportCapaCsvBtn">📊 Exportar Excel (.csv)</button>
        <button type="button" class="btn" id="qiDeliverySheetBtn">📝 Folha de Entrega Processo</button>
      </div>
    </div>

    <div id="qiNewItemBar" class="hidden" style="background:#eff6ff;padding:12px 18px;border-bottom:1px solid #bfdbfe">
      <form id="qiNewItemForm" style="display:grid;grid-template-columns:170px 1.4fr 110px 135px 1fr auto auto;gap:8px;align-items:end">
        <label style="font-size:11px;font-weight:700">Grupo<select id="qiNewGroup" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px">${QI_CAPA_GROUPS.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select></label>
        <label style="font-size:11px;font-weight:700">Alínea / Ponto Operacional<input id="qiNewTitle" placeholder="Ex: Encomendar alcatifa vermelha..." required style="padding:7px;border:1px solid #cbd5e1;border-radius:6px"></label>
        <label style="font-size:11px;font-weight:700">Trata<select id="qiNewHandledBy" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px"><option value="Nós">Nós (QI)</option><option value="Cliente">Cliente</option></select></label>
        <label style="font-size:11px;font-weight:700">Data Limite<input id="qiNewDue" type="date" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px"></label>
        <label style="font-size:11px;font-weight:700">Notas<input id="qiNewNotes" placeholder="Observações..." style="padding:7px;border:1px solid #cbd5e1;border-radius:6px"></label>
        <button class="btn primary" style="height:34px">Guardar</button>
        <button type="button" class="btn" id="qiCancelNewItem" style="height:34px">Cancelar</button>
      </form>
    </div>

    <div style="padding:14px 18px;max-height:70vh;overflow-y:auto;display:grid;gap:14px">
      ${groups.map(group => {
        const groupItems = items.filter(x => x.group === group);
        if (!groupItems.length) return '';
        return `
        <div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;box-shadow:0 1px 3px rgba(0,0,0,.03)">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <b style="font-size:12px;text-transform:uppercase;color:#334155;letter-spacing:0.05em">${esc(group)} (${groupItems.filter(x => x.state === 'Concluído').length}/${groupItems.length})</b>
          </div>
          <div style="display:grid;gap:6px">
            <div style="display:grid;grid-template-columns:130px minmax(180px,1.5fr) 115px 132px minmax(140px,1fr) 32px;gap:8px;font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase;padding:0 6px">
              <span>Estado</span>
              <span>Alínea / Descrição (editável)</span>
              <span>Quem Trata</span>
              <span>Data Limite</span>
              <span>Notas</span>
              <span></span>
            </div>
            ${groupItems.map(item => {
              const isDone = item.state === 'Concluído';
              const isNa = item.state === 'Não aplicável';
              return `
              <div class="qi-capa-row" data-capa-key="${esc(item.key)}" style="display:grid;grid-template-columns:130px minmax(180px,1.5fr) 115px 132px minmax(140px,1fr) 32px;gap:8px;align-items:center;background:${isDone ? '#f0fdf4' : isNa ? '#f8fafc' : '#fff'};border:1px solid ${isDone ? '#bbf7d0' : '#e2e8f0'};padding:6px 8px;border-radius:7px;opacity:${isNa ? '0.65' : '1'}">
                <select data-capa-field="state" style="padding:5px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;font-weight:700;color:${isDone ? '#166534' : item.state === 'Em curso' ? '#1d4ed8' : isNa ? '#64748b' : '#b45309'};background:#fff">
                  ${[['Por fazer', '⏳ Pendente'], ['Em curso', '🔄 Pedido / Curso'], ['Concluído', '✓ OK / Concluído'], ['Não aplicável', '— N/A']].map(([val, lbl]) => `<option value="${val}" ${(item.state === val || (val === 'Por fazer' && item.state === 'Por tratar')) ? 'selected' : ''}>${lbl}</option>`).join('')}
                </select>
                <input data-capa-field="label" value="${esc(item.label)}" style="padding:5px 8px;border:1px solid transparent;border-radius:6px;font-size:12.5px;font-weight:600;color:#0f172a;background:transparent;${isDone ? 'text-decoration:line-through;color:#64748b' : ''}" title="Clica para editar o texto da alínea">
                <select data-capa-field="handledBy" style="padding:5px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;background:#fff">
                  <option value="Nós" ${item.handledBy !== 'Cliente' ? 'selected' : ''}>🏢 Nós (QI)</option>
                  <option value="Cliente" ${item.handledBy === 'Cliente' ? 'selected' : ''}>👤 Cliente</option>
                </select>
                <input type="date" data-capa-field="due" value="${esc(item.due || '')}" style="padding:5px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;background:#fff" title="Data limite (gera alerta automático)">
                <input data-capa-field="notes" value="${esc(item.notes || '')}" placeholder="Notas..." style="padding:5px 8px;border:1px solid #e2e8f0;border-radius:6px;font-size:12px;background:#fff">
                <button type="button" class="icon-btn danger" data-capa-del="${esc(item.key)}" title="Remover esta alínea da feira">×</button>
              </div>`;
            }).join('')}
          </div>
        </div>`;
      }).join('')}
    </div>`);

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
      $('#qiNewItemForm').onsubmit = async e => {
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
            notes: $('#qiNewNotes').value.trim()
          }
        });
        triggerAlertsSync();
        await refreshData();
        toast('Alínea adicionada à Capa da Feira');
        renderModal();
        if (openFairDetail) openFairDetail(fairId);
      };
    }

    $('#qiPrintCapaBtn').onclick = () => openFairCapaAndCostsPrint(fair, items, d.budget || [], d.cost || [], toast, { showCosts: false });
    $('#qiExportCapaCsvBtn').onclick = () => exportFairCapaAndCostsCsv(fair, items, d.budget || [], d.cost || [], toast);
    if ($('#qiAdjudicationEmailBtn')) $('#qiAdjudicationEmailBtn').onclick = () => openAdjudicationEmailModal(fair, d.truck || [], ctx);
    $('#qiDeliverySheetBtn').onclick = () => openProcessDeliverySheet({ fair, team: d.fair_team || [], workers: d.workers || [] }, ctx);

    const saveItemRow = async (rowEl) => {
      const key = rowEl.dataset.capaKey;
      const item = items.find(x => x.key === key);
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
        completedAt: state === 'Concluído' ? new Date().toISOString() : ''
      };

      if (item.recordId) {
        await api(`/records/${item.recordType}/${encodeURIComponent(item.recordId)}`, {
          method: 'PATCH',
          json: payload
        });
      } else {
        await api('/records/task', { method: 'POST', json: payload });
      }
      triggerAlertsSync();
      await refreshData();
      renderModal();
      if (openFairDetail) openFairDetail(fairId);
    };

    $$('.qi-capa-row').forEach(rowEl => {
      rowEl.querySelectorAll('select, input').forEach(inp => {
        inp.onchange = () => saveItemRow(rowEl);
      });
    });

    $$('[data-capa-del]').forEach(btn => {
      btn.onclick = async () => {
        const key = btn.dataset.capaDel;
        const item = items.find(x => x.key === key);
        if (!item || !confirm(`Remover a alínea "${item.label}" desta feira?`)) return;
        if (item.recordId) {
          await api(`/records/${item.recordType}/${encodeURIComponent(item.recordId)}`, { method: 'DELETE' });
        }
        if (item.qiCapaId) {
          const removedCapaIds = [...new Set([...(fair.removedCapaIds || []), item.qiCapaId])];
          await api('/records/fair/' + encodeURIComponent(fairId), {
            method: 'PATCH',
            json: { ...fair, removedCapaIds }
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

// Modal de Minuta de Adjudicação de Transporte
// Quadro de Adjudicação de Transporte (formato da folha Excel: Exportação a verde, Importação a rosa, total e moradas)
const TBD_LOAD = 'A definir pelo transportador';

export function defaultAdjudicationRows({ fair = {}, quotes = [] } = {}) {
  const q = quotes.find(x => !x.archived && x.docType === 'freight_quote' && x.status === 'Adjudicada') || quotes.find(x => !x.archived && x.docType === 'freight_quote') || {};
  const vehicle = /grup/i.test(q.vehicleType || '') ? `Grupagem${q.ldm ? ` (${q.ldm} LDM)` : ''}` : '1 Camião Completo (13.6 LDM)';
  const split = v => { const s = String(v || ''); return { date: s.slice(0, 10), time: s.length > 10 ? s.slice(11, 16) : '' }; };
  const unload = split(fair.buildStart), reload = split(fair.dismantleEnd || fair.dismantleStart);
  return [
    { service: 'Exportação', transport: vehicle, loadDate: '', loadTime: '', unloadDate: unload.date, unloadTime: unload.time, price: Number(q.exportPrice || 0) || '' },
    { service: 'Importação', transport: vehicle, loadDate: reload.date, loadTime: reload.time, unloadDate: '', unloadTime: '', price: Number(q.importPrice || 0) || '' }
  ];
}

export function adjudicationTotal(rows = []) {
  return Math.round(rows.reduce((s, r) => s + (Number(r.price) || 0), 0) * 100) / 100;
}

const fmtDayPt = d => (d ? d.split('-').reverse().join('/') : '');
const cellWhen = (date, time) => (date ? `${fmtDayPt(date)}${time ? ` ${time}` : ''}` : TBD_LOAD);
const eur = n => (Number(n) || 0).toLocaleString('pt-PT', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' €';

const ADJ_FONT = "Calibri,'Segoe UI',Arial,sans-serif";
export function adjudicationTableHtml({ rows = [], fair = {}, esc = v => String(v ?? '') } = {}) {
  const venue = [fair.venue, fair.address || [fair.city, fair.country].filter(Boolean).join(', ')].filter(Boolean);
  const td = 'border:1px solid #94a3b8;padding:4px 8px;text-align:center;font-size:11px;white-space:nowrap';
  const th = 'border:1px solid #94a3b8;padding:4px 8px;text-align:center;font-size:11px;font-weight:700;background:#f1f5f9';
  const tbl = `border-collapse:collapse;width:auto;font-family:${ADJ_FONT};color:#0f172a`;
  return `<table cellpadding="0" cellspacing="0" style="${tbl}">
    <thead><tr><th style="${th}">SERVIÇO</th><th style="${th}">TRANSPORTE</th><th style="${th}">DATA DE CARGA</th><th style="${th}">DATA DESCARGA</th><th style="${th}">PREÇO UNITÁRIO</th></tr></thead>
    <tbody>${rows.map(r => { const bg = /import/i.test(r.service) ? '#fecaca' : '#dcfce7'; return `<tr><td style="${td};background:${bg};font-weight:700">${esc(String(r.service || '').toUpperCase())}</td><td style="${td};background:${bg}">${esc(r.transport || '')}</td><td style="${td};background:${bg}">${esc(cellWhen(r.loadDate, r.loadTime))}</td><td style="${td};background:${bg}">${esc(cellWhen(r.unloadDate, r.unloadTime))}</td><td style="${td};background:${bg}">${r.price === '' || r.price == null ? '' : esc(eur(r.price))}</td></tr>`; }).join('')}
    <tr><td colspan="4" style="${td};font-weight:700;text-align:right">VALOR TOTAL</td><td style="${td};font-weight:700">${esc(eur(adjudicationTotal(rows)))}</td></tr></tbody>
  </table>
  <br>
  <table cellpadding="0" cellspacing="0" style="${tbl}">
    <tr><th style="${th};text-decoration:underline">Morada da Feira:</th><th style="${th};text-decoration:underline">Morada das Nossas Instalações</th></tr>
    <tr><td style="${td};line-height:1.5;white-space:normal;min-width:200px">${venue.map(esc).join('<br>') || '—'}</td><td style="${td};line-height:1.5;white-space:normal;min-width:200px">${esc(QI_DEFAULT_ADDRESS.address).replace(', 4620', '<br>4620')}</td></tr>
  </table>`;
}

export function adjudicationTableText(rows = []) {
  return rows.map(r => `• ${String(r.service || '').toUpperCase()} — ${r.transport || ''} — Carga: ${cellWhen(r.loadDate, r.loadTime)} — Descarga: ${cellWhen(r.unloadDate, r.unloadTime)} — ${r.price === '' ? 'Preço a indicar' : eur(r.price)}`).join('\n') + `\n• VALOR TOTAL: ${eur(adjudicationTotal(rows))}`;
}

// Assunto: "Adjudicação <Feira> <Mês> <Ano>" (mês/ano da montagem ou, na falta, do início da feira)
const PT_MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export function adjudicationEmailSubject(fair = {}) {
  const ref = String(fair.eventStart || fair.start || fair.buildStart || fair.dismantleStart || '').slice(0, 10);
  const m = ref.match(/^(\d{4})-(\d{2})/);
  return ['Adjudicação', fair.name || 'Feira', m ? PT_MONTHS[Number(m[2]) - 1] : '', m ? m[1] : ''].filter(Boolean).join(' ');
}

export const ADJUDICATION_NOTES = [
  'As datas e horas fixadas nesta adjudicação têm caráter estritamente irrevogável.',
  'Na fatura deverá constar sempre o nome da Feira, Edição e Ano, devendo este e-mail de adjudicação ser anexado à mesma.',
  'Em caso de carga completa, o camião deverá ser lacrado no final do carregamento, tanto nas nossas instalações como no regresso da feira.',
  `O horário limite para a carga de camiões nas nossas instalações de Lousada é, irrevogavelmente, até às ${QI_DEFAULT_ADDRESS.loadingCutoffTime}. Após este horário, eventuais custos adicionais serão imputados ao transportador.`
];

export const DEFAULT_EMAIL_SIGNATURE = `Com os melhores cumprimentos,
Eduardo Machado
Departamento de Logística

Rua da Indústria, Nº 192, Pavilhão 7/8
4620-025 - Lugar de Várzea
Pias – Lousada-Portugal
---
Só imprima esta mensagem se estritamente necessário. O ambiente agradece.
A informação contida neste e-mail e os ficheiros anexos são confidenciais e deverão ser lidos única e exclusivamente pelo indivíduo ou entidade a quem são dirigidos. Se recebeu esta comunicação por erro, por favor, informe de imediato o remetente e apague a mensagem e os ficheiros anexos sem os ler, copiar, gravar, distribuir ou divulgar ou fazer qualquer outro uso da informação. O correio electrónico via Internet não permite assegurar a confidencialidade ou a correcta recepção das mensagens, pelo que não assumimos qualquer responsabilidade por possíveis danos causados.

The information contained in this email, and any attachment and response string, are confidential and may be legally privileged and is intended for the exclusive use of the above named addressee. If you receive this communication in error, please notify the sender immediately and delete it, and all its attached documents. If you are not the intended recipient, you are expressly prohibited from reading, copying, distributing, disseminating or, in any other way, using any of the information contained. Please note that Internet e-mail guarantees neither the confidentiality nor the proper receipt of the message sent, so that we shall not be liable for any damages caused.`;

export function readEmailSignature() {
  try { return localStorage.getItem('slEmailSignature') ?? DEFAULT_EMAIL_SIGNATURE; } catch { return DEFAULT_EMAIL_SIGNATURE; }
}

// Assinatura: o que vem antes de "---" fica normal; o aviso legal depois de "---" fica pequeno e cinzento.
export function signatureHtml(sig = '', esc = v => String(v ?? '')) {
  const [main, legal = ''] = String(sig || '').split(/\n-{3,}\n/);
  const lines = esc(main.trim()).replace(/\n/g, '<br>');
  const legalHtml = legal.trim() ? `<p style="margin:12px 0 0;font-size:9px;line-height:1.35;color:#64748b">${esc(legal.trim()).replace(/\n\n/g, '</p><p style="margin:8px 0 0;font-size:9px;line-height:1.35;color:#64748b">').replace(/\n/g, '<br>')}</p>` : '';
  return `<p style="margin:16px 0 0">${lines}</p>${legalHtml}`;
}

export function adjudicationEmailHtml({ rows = [], fair = {}, signature = DEFAULT_EMAIL_SIGNATURE, esc = v => String(v ?? '') } = {}) {
  const p = 'margin:0 0 10px';
  const h = 'margin:16px 0 6px;font-size:12px;font-weight:700';
  return `<div style="font-family:${ADJ_FONT};font-size:12px;color:#0f172a;line-height:1.45">
  <p style="${p}">Exmos. Senhores,</p>
  <p style="${p}">Vimos por este meio confirmar a adjudicação do serviço de transporte para a Feira "${esc(fair.name || 'Feira')}", com os seguintes dados e requisitos operacionais:</p>
  <p style="${h}">1. Dados do serviço e moradas</p>
  ${adjudicationTableHtml({ rows, fair, esc })}
  <p style="${h}">2. Notas e condições obrigatórias</p>
  <ol style="margin:0 0 10px;padding-left:20px">${ADJUDICATION_NOTES.map(n => `<li style="margin:0 0 4px">${esc(n)}</li>`).join('')}</ol>
  <p style="${p}">Agradecemos a confirmação por esta via com indicação dos contactos do motorista e matrícula do reboque assim que possível.</p>
  ${signatureHtml(signature, esc)}
</div>`;
}

// Quadro + e-mail de adjudicação. opts.quote pré-preenche a partir de uma cotação; opts.onConfirm faz a adjudicação.
export function openAdjudicationEmailModal(fair, trucks = [], ctx, quotes = [], opts = {}) {
  const { $, $$, esc, modal, toast, api } = ctx;
  const fromQuote = opts.quote ? defaultAdjudicationRows({ fair, quotes: [{ ...opts.quote, docType: 'freight_quote', status: 'Adjudicada' }] }) : null;
  let rows = fromQuote || (Array.isArray(fair.adjudicationTable) && fair.adjudicationTable.length ? fair.adjudicationTable.map(r => ({ ...r })) : defaultAdjudicationRows({ fair, quotes }));
  if (fromQuote && Array.isArray(fair.adjudicationTable)) {
    // mantém datas já preenchidas no quadro guardado
    rows = rows.map(r => { const old = fair.adjudicationTable.find(x => x.service === r.service) || {}; return { ...r, loadDate: old.loadDate || r.loadDate, loadTime: old.loadTime || r.loadTime, unloadDate: old.unloadDate || r.unloadDate, unloadTime: old.unloadTime || r.unloadTime }; });
  }
  let confirmed = !opts.onConfirm;
  let to = opts.quote?.contactEmail || opts.to || '';
  let subject = adjudicationEmailSubject(fair);
  let signature = readEmailSignature();
  const rowHtml = (r, i) => `<tr data-adj-row="${i}" class="${/import/i.test(r.service) ? 'imp' : 'exp'}">
      <td><select data-adj="service"><option ${r.service === 'Exportação' ? 'selected' : ''}>Exportação</option><option ${r.service === 'Importação' ? 'selected' : ''}>Importação</option></select></td>
      <td><input data-adj="transport" value="${esc(r.transport || '')}"></td>
      <td><div class="adj-when"><input type="date" data-adj="loadDate" value="${esc(r.loadDate || '')}"><input type="time" data-adj="loadTime" value="${esc(r.loadTime || '')}"></div></td>
      <td><div class="adj-when"><input type="date" data-adj="unloadDate" value="${esc(r.unloadDate || '')}"><input type="time" data-adj="unloadTime" value="${esc(r.unloadTime || '')}"></div></td>
      <td><input type="number" step="0.01" min="0" data-adj="price" value="${esc(r.price ?? '')}" placeholder="0.00"></td>
      <td><button type="button" class="icon-btn danger" data-adj-del="${i}" title="Remover linha">×</button></td>
    </tr>`;
  const emailHtml = () => adjudicationEmailHtml({ rows, fair, signature, esc });
  const render = () => {
    modal(`<div class="modal-head"><div><h3>✉️ Adjudicação de Transporte · ${esc(fair.name || 'Feira')}</h3><small>${opts.quote ? `Cotação de ${esc(opts.quote.carrier || 'transportadora')} — confirma os valores e as datas antes de adjudicar.` : 'Confirma o quadro; o e-mail atualiza-se sozinho.'}</small></div><button class="btn" data-close>Fechar</button></div>
    <div class="adj-wrap">
      <div class="adj-head"><b>Quadro de adjudicação</b><div class="actions"><button type="button" class="btn compact" data-adj-add="Exportação">+ Exportação</button><button type="button" class="btn compact" data-adj-add="Importação">+ Importação</button></div></div>
      <table class="adj-edit"><thead><tr><th>Serviço</th><th>Transporte</th><th>Data de carga</th><th>Data descarga</th><th>Preço unitário (€)</th><th></th></tr></thead><tbody>${rows.map(rowHtml).join('')}</tbody>
      <tfoot><tr><td colspan="4">Valor total</td><td id="adjTotal">${esc(eur(adjudicationTotal(rows)))}</td><td></td></tr></tfoot></table>
      <div class="adj-mail">
        <div class="adj-mail-fields">
          <label><span>Para</span><input type="email" id="adjTo" value="${esc(to)}" placeholder="email da transportadora"></label>
          <label><span>Assunto</span><input id="adjSubject" value="${esc(subject)}"></label>
        </div>
        <div class="adj-preview" id="adjEmailPreview" contenteditable="true" spellcheck="false">${emailHtml()}</div>
        <details class="adj-sig"><summary>Editar assinatura</summary><textarea id="adjSignature" rows="7">${esc(signature)}</textarea><small>O texto depois de uma linha com "---" sai pequeno e cinzento (aviso legal).</small></details>
      </div>
      <div class="adj-actions">
        <button type="button" class="btn" id="adjPrintBtn">🖨️ Imprimir / PDF</button>
        <button type="button" class="btn" id="adjSaveBtn">💾 Guardar quadro</button>
        <button type="button" class="btn" id="adjCopyBtn">📋 Copiar e-mail</button>
        <button type="button" class="btn primary" id="adjMailBtn">${confirmed ? '✉️ Abrir e-mail' : '✓ Adjudicar e abrir e-mail'}</button>
      </div>
    </div>`);
    const read = () => {
      rows = $$('[data-adj-row]').map(tr => { const o = {}; tr.querySelectorAll('[data-adj]').forEach(i => { o[i.dataset.adj] = i.dataset.adj === 'price' ? (i.value === '' ? '' : Number(i.value)) : i.value; }); return o; });
      to = $('#adjTo').value.trim(); subject = $('#adjSubject').value.trim();
    };
    const refresh = () => { read(); $('#adjTotal').textContent = eur(adjudicationTotal(rows)); $('#adjEmailPreview').innerHTML = emailHtml(); $$('[data-adj-row]').forEach((tr, i) => tr.className = /import/i.test(rows[i].service) ? 'imp' : 'exp'); };
    $$('[data-adj]').forEach(i => { i.oninput = refresh; i.onchange = refresh; });
    $('#adjSignature').oninput = e => { signature = e.target.value; try { localStorage.setItem('slEmailSignature', signature); } catch {} $('#adjEmailPreview').innerHTML = emailHtml(); };
    $$('[data-adj-add]').forEach(b => b.onclick = () => { read(); const base = [...rows].reverse().find(r => r.service === b.dataset.adjAdd) || defaultAdjudicationRows({ fair, quotes }).find(r => r.service === b.dataset.adjAdd); const li = rows.map(r => r.service).lastIndexOf(b.dataset.adjAdd); rows.splice(li >= 0 ? li + 1 : rows.length, 0, { ...base, service: b.dataset.adjAdd }); render(); });
    $$('[data-adj-del]').forEach(b => b.onclick = () => { read(); rows.splice(Number(b.dataset.adjDel), 1); render(); });
    const save = async () => { read(); await api('/records/fair/' + encodeURIComponent(fair.id), { method: 'PATCH', json: { ...fair, adjudicationTable: rows } }); fair.adjudicationTable = rows; };
    const copyEmail = async () => {
      const html = $('#adjEmailPreview').innerHTML, text = $('#adjEmailPreview').innerText;
      try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]); return true; }
      catch { try { await navigator.clipboard.writeText(text); } catch {} return false; }
    };
    $('#adjSaveBtn').onclick = async () => { await save(); toast('Quadro de adjudicação guardado'); };
    $('#adjCopyBtn').onclick = async () => { read(); toast(await copyEmail() ? 'E-mail copiado: cola (Ctrl+V) no corpo do e-mail' : 'E-mail copiado como texto'); };
    $('#adjMailBtn').onclick = async () => {
      read();
      if (!confirmed) {
        if (!confirm(`Adjudicar o transporte por ${eur(adjudicationTotal(rows))}? O valor fica no Apuramento de Custos (Camiões).`)) return;
        try { await opts.onConfirm(rows); } catch (e) { toast('Erro ao adjudicar: ' + (e?.message || e)); return; }
        confirmed = true;
        $('#adjMailBtn').textContent = '✉️ Abrir e-mail';
      }
      await save();
      await copyEmail();
      location.href = `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}`;
      toast('O corpo do e-mail está copiado: cola (Ctrl+V) na mensagem nova');
    };
    $('#adjPrintBtn').onclick = () => { read(); openPrintableHtmlWindow(`<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>${esc(subject)}</title><style>body{margin:0;padding:24px}td,th{-webkit-print-color-adjust:exact;print-color-adjust:exact}.no-print{text-align:right;margin-bottom:12px}@media print{.no-print{display:none}@page{size:A4;margin:14mm}}</style></head><body><div class="no-print"><button>🖨️ Imprimir / Guardar PDF</button></div><p style="font:700 13px ${ADJ_FONT};margin:0 0 12px">Assunto: ${esc(subject)}</p>${$('#adjEmailPreview').innerHTML}</body></html>`, toast); };
  };
  render();
}
// Hub Central de Transporte da Feira
export async function openFairTransportHubModal(fairId, fairDataFn, ctx) {
  const { $, esc, fmtDate, modal } = ctx;
  const d = await fairDataFn(fairId);
  const fair = d.fair || {};
  const trucks = d.truck || [];

  modal(`<div class="modal-head" style="background:#0f172a;color:#fff;border-bottom:none">
    <div>
      <h3 style="color:#fff">🚚 Gestão de Transportes — ${esc(fair.name || 'Feira')}</h3>
      <small style="color:#94a3b8">Camiões 13.6 LDM, cotações, guias CMR, plano de estiva 2D e minuta de adjudicação</small>
    </div>
    <button class="btn" data-close>Fechar</button>
  </div>
  <div style="background:#f8fafc;padding:12px 18px;border-bottom:1px solid #e2e8f0;display:flex;gap:8px;flex-wrap:wrap">
    <button class="btn compact primary" id="hubMinutaBtn">✉️ Adjudicação (quadro + e-mail)</button>
    <button class="btn compact" id="hubLdmBtn">📐 Calculador LDM & Estiva 2D</button>
    <button class="btn compact" id="hubFleetBtn">📅 Cronograma de Frotas</button>
    <button class="btn compact" id="hubQuotesBtn">💶 Cotações de Frete</button>
    <button class="btn compact" id="hubClaimsBtn">⚠️ Danos de Carga (CMR)</button>
  </div>
  <div style="padding:16px 20px;max-height:70vh;overflow-y:auto">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <h4 style="margin:0">Viaturas & Camiões Alocados (${trucks.length})</h4>
    </div>
    ${trucks.length ? trucks.map(t => `
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;margin-bottom:10px;box-shadow:0 1px 2px rgba(0,0,0,.03)">
        <div style="display:flex;justify-content:space-between;align-items:flex-start">
          <div>
            <b style="font-size:14px;color:#0f172a">${esc(t.company || t.type || 'Camião')}</b>
            <span class="mono-badge" style="font-size:11px;background:#e2e8f0;padding:2px 6px;border-radius:4px;margin-left:6px;font-weight:700">${esc(t.plate || 'Sem matrícula')}</span>
            <div style="font-size:12px;color:#64748b;margin-top:4px">
              Data de Carga: <b>${fmtDate(t.date)} ${esc(t.time || '')}</b> · Motorista: <b>${esc(t.driver || 'A indicar')}</b>
            </div>
          </div>
          <span style="font-size:11px;font-weight:700;color:#16a34a;background:#dcfce7;padding:3px 8px;border-radius:6px">${esc(t.commercialStatus || 'Alocado')}</span>
        </div>
      </div>
    `).join('') : '<div class="empty helpful" style="padding:24px;text-align:center">Nenhum camião alocado a esta feira ainda.</div>'}
  </div>`);

  $('#hubMinutaBtn').onclick = () => openAdjudicationEmailModal(fair, trucks, ctx);
  $('#hubLdmBtn').onclick = async () => {
    const tid = trucks[0]?.id || '';
    const m = await import('./fair-cargo-planner.js');
    m.openCargoPlannerModal(fairId, tid, fairDataFn, ctx);
  };
  $('#hubFleetBtn').onclick = async () => {
    const m = await import('./fleet-timeline-ui.js');
    m.openFleetTimelineModal(fairId, ctx);
  };
  $('#hubQuotesBtn').onclick = async () => {
    const m = await import('./freight-quotes-ui.js');
    m.openFreightQuotesModal(fairId, fairDataFn, ctx);
  };
  $('#hubClaimsBtn').onclick = async () => {
    const m = await import('./cargo-damage-claims.js');
    m.openCargoDamageClaimsModal(fairId, '', fairDataFn, ctx);
  };
}

export function openPrintableHtmlWindow(html, toast) {
  const w = window.open('about:blank', '_blank');
  if (!w) {
    if (toast) toast('Permite a abertura de janelas para imprimir ou guardar em PDF.');
    return null;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  const pb = w.document.querySelector('.no-print button, .btn-print');
  if (pb) pb.onclick = () => w.print();
  try { w.focus(); } catch {}
  return w;
}

export function openProcessDeliverySheet({ fair = {}, team = [], workers = [] } = {}, ctx = {}) {
  const html = generateProcessDeliverySheetHtml({ fair, team, workers });
  return openPrintableHtmlWindow(html, ctx.toast);
}

export function openStandProposalFlow({ fair = {}, projects = [] } = {}, ctx = {}) {
  const { $$, esc, modal, closeModal, toast } = ctx;
  if (!projects.length) return toast?.('Cria primeiro um Stand / Projeto nesta feira.');
  modal(`<div class="modal-head"><div><h3>📄 Proposta de Orçamento Stand (Quality Impact)</h3><small>${projects.length > 1 ? 'Escolhe o projeto e a língua da proposta:' : 'Escolhe a língua da proposta:'}</small></div><button class="btn" data-close>Fechar</button></div><div class="quick-create-grid">${projects.map(p => `<div class="proposal-pick"><b>🏗️ ${esc(p.projectName || p.name || 'Stand')}</b><small>${esc(p.client || 'Cliente')}${p.standSize ? ` · ${esc(p.standSize)} m²` : ''}</small><div class="actions"><button type="button" class="btn primary" data-pick-proj="${esc(p.id)}" data-lang="pt">🇵🇹 Português</button><button type="button" class="btn" data-pick-proj="${esc(p.id)}" data-lang="en">🇬🇧 English</button></div></div>`).join('')}</div>`);
  $$('[data-pick-proj]').forEach(b => {
    b.onclick = () => {
      const p = projects.find(x => String(x.id) === String(b.dataset.pickProj));
      closeModal();
      openPrintableHtmlWindow(generateStandProposalHtml({ fair, project: p, lang: b.dataset.lang }), toast);
    };
  });
}

// Orçamento de uma rubrica em linhas livres (por stand, geral da feira ou outra descrição); o Orçamentado da rubrica passa a ser a soma.
export function rubricStandLines(budgets = [], fairId, rubric) {
  return (budgets || []).filter(b => !b.archived && String(b.fairId) === String(fairId) && String(b.category || b.rubric || '').trim() === rubric && b.isStandBudget);
}

export function openRubricStandBudgetModal({ fairId, rubric, projects = [], budgets = [], ctx = {}, onSaved } = {}) {
  const { $, $$, esc, euro, api, modal, closeModal, toast } = ctx;
  const saved = rubricStandLines(budgets, fairId, rubric);
  const direct = (budgets || []).find(b => !b.archived && String(b.fairId) === String(fairId) && String(b.category || b.rubric || '').trim() === rubric && b.isDirectRubricEntry);
  const fmt = n => (euro ? euro(n) : `${Number(n || 0).toFixed(2)} €`);
  const projName = p => p ? (p.projectName || p.name || 'Stand') : '';
  const labelOf = b => String(b.description || '').split(' · ').slice(1).join(' · ') || (b.projectId ? projName(projects.find(p => String(p.id) === String(b.projectId))) : 'Geral da feira');
  let lines = saved.map(b => ({ id: b.id, projectId: b.projectId || '', label: labelOf(b), amount: Number(b.amount || 0) }));
  if (!lines.length) lines = direct && Number(direct.amount) > 0 ? [{ projectId: '', label: 'Geral da feira', amount: Number(direct.amount) }] : [{ projectId: projects[0]?.id || '', label: projName(projects[0]) || 'Geral da feira', amount: '' }];
  const lineHtml = (l, i) => `<div class="rsl-row" data-rsl="${i}">
      <select data-rsl-proj aria-label="Stand"><option value="">Geral da feira / outro</option>${projects.map(p => `<option value="${esc(p.id)}" ${String(p.id) === String(l.projectId) ? 'selected' : ''}>${esc(projName(p))}${p.stand ? ` · ${esc(p.stand)}` : ''}</option>`).join('')}</select>
      <input data-rsl-label value="${esc(l.label)}" placeholder="Descrição (ex.: Geral da feira)" aria-label="Descrição">
      <input type="number" step="0.01" min="0" data-rsl-amount value="${l.amount === '' ? '' : esc(l.amount)}" placeholder="0.00" aria-label="Valor">
      <button type="button" class="icon-btn danger" data-rsl-del title="Remover linha">×</button>
    </div>`;
  const read = () => { lines = $$('[data-rsl]').map(row => ({ id: lines[Number(row.dataset.rsl)]?.id, projectId: row.querySelector('[data-rsl-proj]').value, label: row.querySelector('[data-rsl-label]').value.trim(), amount: row.querySelector('[data-rsl-amount]').value === '' ? '' : Math.max(0, Number(row.querySelector('[data-rsl-amount]').value)) })); };
  const total = () => lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const draw = () => {
    $('#rslRows').innerHTML = lines.map(lineHtml).join('');
    $('#rubricStandTotal').textContent = fmt(total());
    $$('[data-rsl-amount]').forEach(i => { i.oninput = () => { read(); $('#rubricStandTotal').textContent = fmt(total()); }; });
    $$('[data-rsl-proj]').forEach(sel => { sel.onchange = () => { const row = sel.closest('[data-rsl]'), lab = row.querySelector('[data-rsl-label]'); const p = projects.find(x => String(x.id) === sel.value); lab.value = p ? projName(p) : 'Geral da feira'; read(); }; });
    $$('[data-rsl-label]').forEach(i => { i.oninput = read; });
    $$('[data-rsl-del]').forEach(b => { b.onclick = () => { read(); lines.splice(Number(b.closest('[data-rsl]').dataset.rsl), 1); draw(); }; });
  };
  modal(`<div class="modal-head"><div><h3>${esc(rubric)} · orçamento em linhas</h3><small>Uma linha por stand, um valor geral da feira, ou ambos. O Orçamentado da rubrica é a soma.</small></div><button class="btn" data-close>Fechar</button></div>
  <form id="rubricStandForm" class="rubric-stand-form">
    <div class="rsl-head"><span>Stand</span><span>Descrição</span><span>Valor (€)</span><span></span></div>
    <div id="rslRows"></div>
    <div class="rsl-add"><button type="button" class="btn compact" id="rslAddStand">+ Linha de stand</button><button type="button" class="btn compact" id="rslAddGeneral">+ Valor geral da feira</button></div>
    <div class="rubric-stand-total"><span>Total da rubrica</span><b id="rubricStandTotal"></b></div>
    ${direct && Number(direct.amount) > 0 ? `<div class="muted" style="font-size:11.5px">O valor geral anterior (${fmt(direct.amount)}) passa a ser uma linha deste quadro.</div>` : ''}
    <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div>
  </form>`);
  draw();
  $('#rslAddStand').onclick = () => { read(); const used = new Set(lines.map(l => String(l.projectId))); const p = projects.find(x => !used.has(String(x.id))); lines.push({ projectId: p?.id || '', label: p ? projName(p) : '', amount: '' }); draw(); $$('[data-rsl-amount]').at(-1)?.focus(); };
  $('#rslAddGeneral').onclick = () => { read(); lines.push({ projectId: '', label: 'Geral da feira', amount: '' }); draw(); $$('[data-rsl-amount]').at(-1)?.focus(); };
  $('#rubricStandForm').onsubmit = async e => {
    e.preventDefault();
    read();
    const keep = lines.filter(l => Number(l.amount) > 0);
    const ops = [];
    const keptIds = new Set(keep.map(l => l.id).filter(Boolean));
    for (const old of saved) if (!keptIds.has(old.id)) ops.push(api('/records/budget/' + encodeURIComponent(old.id), { method: 'DELETE' }));
    for (const l of keep) {
      const amount = Math.round(Number(l.amount) * 100) / 100;
      const json = { fairId, projectId: l.projectId || '', category: rubric, description: `${rubric} · ${l.label || (l.projectId ? 'Stand' : 'Geral da feira')}`, amount, isStandBudget: true };
      const old = saved.find(b => b.id === l.id);
      ops.push(old ? api('/records/budget/' + encodeURIComponent(old.id), { method: 'PATCH', json: { ...old, ...json } }) : api('/records/budget', { method: 'POST', json }));
    }
    if (keep.length && direct) ops.push(api('/records/budget/' + encodeURIComponent(direct.id), { method: 'DELETE' }));
    await Promise.all(ops);
    closeModal();
    toast(keep.length ? `Orçamento de ${rubric}: ${keep.length} ${keep.length === 1 ? 'linha' : 'linhas'} · ${fmt(total())}` : `Orçamento de ${rubric} limpo`);
    onSaved?.();
  };
}

// Agrega orçamentos e custos pelas 8 Rubricas Oficiais (mesma regra da tabela do Apuramento na ficha da Feira)
export function buildCostRubricsTable({ budgets = [], costs = [] } = {}) {
  const cat = x => String(x.category || x.rubric || '').trim();
  const sum = (list, pred) => list.filter(x => !x.archived && pred(x)).reduce((s, x) => s + Number(x.amount || 0), 0);
  return QI_COST_RUBRICS.map(r => {
    const budgeted = sum(budgets, x => cat(x) === r.label);
    const adjudicated = sum(costs, x => cat(x) === r.label && x.costStage === 'Adjudicado');
    const spent = sum(costs, x => cat(x) === r.label && x.costStage !== 'Adjudicado');
    const stands = budgets.filter(x => !x.archived && x.isStandBudget && cat(x) === r.label).map(x => ({ projectId: x.projectId || '', label: String(x.description || '').split(' · ').slice(1).join(' · ') || (x.projectId ? 'Stand' : 'Geral da feira'), amount: Number(x.amount || 0) }));
    return { id: r.id, label: r.label, budgeted, adjudicated, spent, diff: budgeted - adjudicated - spent, stands };
  });
}

const escCsv = val =>`"${String(val ?? '').replace(/"/g, '""')}"`;

export function exportFairCapaAndCostsCsv(fair = {}, items = [], budgets = [], costs = [], toast) {
  const capaRows = items.length ? items : buildUnifiedCapaModel(fair, [], []);
  const costRows = buildCostRubricsTable({ budgets, costs });
  const totalBudget = costRows.reduce((s, r) => s + r.budgeted, 0);
  const totalCost = costRows.reduce((s, r) => s + r.adjudicated + r.spent, 0);

  const lines = [
    ['CAPA DA FEIRA & APURAMENTO DE CUSTOS - QUALITY IMPACT'].map(escCsv).join(';'),
    ['Feira', fair.name || '—', 'Cidade', fair.city || '—', 'Recinto', fair.venue || '—'].map(escCsv).join(';'),
    ['Início', fair.eventStart || fair.buildStart || '—', 'Fim', fair.eventEnd || fair.dismantleEnd || '—'].map(escCsv).join(';'),
    '',
    ['1. APURAMENTO DE CUSTOS'].map(escCsv).join(';'),
    ['Rubrica Oficial', 'Orçamentado (€)', 'Adjudicado (€)', 'Gasto Real (€)', 'Total Comprometido (€)', 'Saldo (€)'].map(escCsv).join(';'),
    ...costRows.map(r => [
      r.label,
      r.budgeted.toFixed(2),
      r.adjudicated.toFixed(2),
      r.spent.toFixed(2),
      (r.adjudicated + r.spent).toFixed(2),
      r.diff.toFixed(2)
    ].map(escCsv).join(';')),
    ['TOTAL GLOBAL', totalBudget.toFixed(2), '', '', totalCost.toFixed(2), (totalBudget - totalCost).toFixed(2)].map(escCsv).join(';'),
    '',
    ['2. CAPA OPERACIONAL DA FEIRA (REQUISITOS, TAREFAS & QUEM TRATA)'].map(escCsv).join(';'),
    ['Grupo', 'Alínea / Ponto Operacional', 'Estado', 'Quem Trata', 'Data Limite', 'Notas'].map(escCsv).join(';'),
    ...capaRows.map(it => [
      it.group || 'Geral',
      it.label || it.title || '',
      it.state || it.status || 'Por fazer',
      it.handledBy || 'Nós',
      it.due || '',
      it.notes || ''
    ].map(escCsv).join(';'))
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const safeName = String(fair.name || 'feira').replace(/[^a-zA-Z0-9_-]/g, '_');
  a.download = `Capa_e_Custos_${safeName}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  if (toast) toast('Capa da Feira e Custos exportados para Excel (.csv)');
}

export function openFairCapaAndCostsPrint(fair = {}, items = [], budgets = [], costs = [], toast, { showCosts = true, showCapa = true } = {}) {
  const capaRows = items.length ? items : buildUnifiedCapaModel(fair, [], []);
  const costRows = buildCostRubricsTable({ budgets, costs });
  const totalBudget = costRows.reduce((s, r) => s + r.budgeted, 0);
  const totalCost = costRows.reduce((s, r) => s + r.adjudicated + r.spent, 0);
  const escHtml = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const fmtEur = n => Number(n || 0).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${showCosts && showCapa ? 'Capa & Custos' : showCosts ? 'Apuramento de Custos' : 'Capa da Feira'} - ${escHtml(fair.name || 'Feira')}</title>
  <style>
    body{font:12px "Segoe UI",Arial,sans-serif;color:#0f172a;margin:0;padding:24px;background:#f8fafc}
    .sheet{max-width:980px;margin:0 auto;background:#fff;padding:28px 32px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.06)}
    .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:16px}
    h1{margin:0 0 4px;font-size:22px}
    h2{font-size:13px;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid #cbd5e1;padding-bottom:5px;margin:20px 0 8px;color:#1e293b}
    table{width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:14px}
    th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
    th{background:#f1f5f9;font-weight:700;text-transform:uppercase;font-size:10px;color:#475569}
    .num{text-align:right;font-variant-numeric:tabular-nums}
    .tot{background:#f8fafc;font-weight:800}
    .ok{color:#166534;font-weight:700}
    .bad{color:#b91c1c;font-weight:700}
    .st{font-weight:800;white-space:nowrap}
    tr.st-done td{background:#f0fdf4}tr.st-done .st{color:#166534}
    tr.st-doing td{background:#fffbeb}tr.st-doing .st{color:#b45309}
    tr.st-todo td{background:#fef2f2}tr.st-todo .st{color:#b91c1c}
    tr.st-na td{color:#94a3b8}
    .legend{display:flex;gap:14px;font-size:11px;margin:-2px 0 8px}.legend span{display:inline-flex;align-items:center;gap:5px}.legend i{width:11px;height:11px;border-radius:3px;display:inline-block}
    @media print{tr td{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
    .no-print{display:flex;justify-content:space-between;align-items:center;background:#0f172a;color:#fff;padding:10px 16px;border-radius:6px;margin-bottom:16px}
    .btn-print{background:#2563eb;color:#fff;border:none;padding:7px 14px;border-radius:5px;font-weight:700;cursor:pointer}
    @media print{body{background:#fff;padding:0}.sheet{box-shadow:none;padding:0}.no-print{display:none!important}@page{size:A4;margin:10mm}}
  </style></head><body><div class="sheet">
    <div class="no-print"><b>${showCosts && showCapa ? 'Capa da Feira & Apuramento de Custos' : showCosts ? 'Apuramento de Custos' : 'Capa da Feira'}</b><button class="btn-print">🖨️ Imprimir / Guardar PDF</button></div>
    <div class="head">
      <div><h1>${escHtml(fair.name || 'Feira')}</h1><div>${escHtml([fair.city, fair.country, fair.venue].filter(Boolean).join(' · '))}</div></div>
      <div style="text-align:right;font-size:11px;color:#475569"><b>Quality Impact, Lda.</b><br>Emitido em ${new Date().toLocaleDateString('pt-PT')}</div>
    </div>
    ${showCosts ? `<h2>${showCapa ? '1. ' : ''}Apuramento de Custos</h2>
    <table>
      <thead><tr><th>Rubrica Oficial</th><th class="num">Orçamentado</th><th class="num">Gasto / Adjudicado</th><th class="num">Saldo</th></tr></thead>
      <tbody>
        ${costRows.map(r => {
          const spentTotal = r.adjudicated + r.spent;
          return `<tr><td><b>${escHtml(r.label)}</b></td><td class="num">${fmtEur(r.budgeted)}</td><td class="num">${fmtEur(spentTotal)}</td><td class="num ${r.diff < 0 ? 'bad' : 'ok'}">${fmtEur(r.diff)}</td></tr>${(r.stands || []).map(st => `<tr class="sub"><td style="padding-left:22px;color:#475569">↳ ${escHtml(st.label)}</td><td class="num" style="color:#475569">${fmtEur(st.amount)}</td><td></td><td></td></tr>`).join('')}`;
        }).join('')}
        <tr class="tot"><td>TOTAL GLOBAL</td><td class="num">${fmtEur(totalBudget)}</td><td class="num">${fmtEur(totalCost)}</td><td class="num ${totalBudget - totalCost < 0 ? 'bad' : 'ok'}">${fmtEur(totalBudget - totalCost)}</td></tr>
      </tbody>
    </table>` : ''}
    ${showCapa ? `<h2>${showCosts ? '2. ' : ''}Capa Operacional da Feira (${capaRows.filter(x => x.state === 'Concluído' || x.status === 'OK').length}/${capaRows.length} Concluídas)</h2>
    <div class="legend"><span><i style="background:#bbf7d0"></i>Concluído</span><span><i style="background:#fde68a"></i>Pedido / Em curso</span><span><i style="background:#fecaca"></i>Pendente</span><span><i style="background:#e2e8f0"></i>N/A</span></div>
    <table>
      <thead><tr><th>Grupo</th><th>Alínea / Ponto Operacional</th><th>Quem Trata</th><th>Prazo</th><th>Estado</th><th>Notas</th></tr></thead>
      <tbody>
        ${capaRows.map(it => { const st = it.state || it.status || 'Por fazer', cls = st === 'Concluído' || st === 'OK' ? 'st-done' : st === 'Não aplicável' ? 'st-na' : st === 'Em curso' ? 'st-doing' : 'st-todo', lbl = { 'Por fazer': 'Pendente', 'Por tratar': 'Pendente', 'Em curso': 'Pedido / Em curso', 'Não aplicável': 'N/A', OK: 'Concluído' }[st] || st; return `<tr class="${cls}"><td>${escHtml(it.group || '')}</td><td><b>${escHtml(it.label || it.title || '')}</b></td><td>${escHtml(it.handledBy || 'Nós')}</td><td>${escHtml(it.due || '—')}</td><td class="st">${escHtml(lbl)}</td><td>${escHtml(it.notes || '')}</td></tr>`; }).join('')}
      </tbody>
    </table>` : ''}
  </div></body></html>`;

  return openPrintableHtmlWindow(html, toast);
}

export function openFairsCostComparisonModal({ fairs = [], budgets = [], costs = [], esc, euro, modal, toast }) {
  const activeFairs = fairs.filter(f => !f.archived);
  const rowsByFair = activeFairs.map(f => {
    const fBudgets = budgets.filter(b => !b.archived && String(b.fairId) === String(f.id));
    const fCosts = costs.filter(c => !c.archived && String(c.fairId) === String(f.id));
    const rubrics = buildCostRubricsTable({ budgets: fBudgets, costs: fCosts });
    const totalBudget = fBudgets.reduce((s, b) => s + Number(b.amount || 0), 0);
    const totalCost = fCosts.reduce((s, c) => s + Number(c.amount || 0), 0);
    return { fair: f, rubrics, totalBudget, totalCost, diff: totalBudget - totalCost };
  });

  modal(`<div class="modal-head" style="background:#0f172a;color:#fff;border-bottom:none">
    <div>
      <h3 style="color:#fff">📊 Comparativo Multi-Feira & Rubricas (Quality Impact)</h3>
      <small style="color:#cbd5e1">Visão consolidada de Orçamentado vs. Gasto/Adjudicado por Feira e por rubrica</small>
    </div>
    <div style="display:flex;gap:8px">
      <button type="button" class="btn primary" id="cmpExportCsvBtn">📊 Exportar Excel (.csv)</button>
      <button class="btn" data-close>Fechar</button>
    </div>
  </div>
  <div style="padding:16px 20px;max-height:74vh;overflow:auto">
    <table class="table" style="width:100%;font-size:12px;border-collapse:collapse">
      <thead>
        <tr style="background:#f1f5f9;position:sticky;top:0">
          <th style="padding:8px;text-align:left">Feira</th>
          ${QI_COST_RUBRICS.map(r => `<th style="padding:8px;text-align:right">${esc(r.short || r.label)}</th>`).join('')}
          <th style="padding:8px;text-align:right">Orçamento</th>
          <th style="padding:8px;text-align:right">Comprometido</th>
          <th style="padding:8px;text-align:right">Saldo</th>
        </tr>
      </thead>
      <tbody>
        ${rowsByFair.map(row => `<tr style="border-bottom:1px solid #e2e8f0">
          <td style="padding:8px"><b>${esc(row.fair.name || 'Feira')}</b><br><small class="muted">${esc(row.fair.city || '')}</small></td>
          ${row.rubrics.map(rub => `<td style="padding:8px;text-align:right;font-variant-numeric:tabular-nums">${rub.adjudicated + rub.spent > 0 ? euro(rub.adjudicated + rub.spent) : '<span class="muted">—</span>'}</td>`).join('')}
          <td style="padding:8px;text-align:right;font-weight:700">${euro(row.totalBudget)}</td>
          <td style="padding:8px;text-align:right;font-weight:700">${euro(row.totalCost)}</td>
          <td style="padding:8px;text-align:right;font-weight:800" class="${row.diff < 0 ? 'bad' : 'good'}">${euro(row.diff)}</td>
        </tr>`).join('') || '<tr><td colspan="12" class="empty">Sem feiras ativas para comparar.</td></tr>'}
      </tbody>
    </table>
  </div>`);

  const modalBox = document.querySelector('#modal .modal-box');
  if (modalBox) modalBox.style.width = 'min(1180px, 96vw)';

  const expBtn = document.getElementById('cmpExportCsvBtn');
  if (expBtn) {
    expBtn.onclick = () => {
      const headers = ['Feira', 'Cidade', ...QI_COST_RUBRICS.map(r => r.label), 'Orçamento Total (€)', 'Gasto/Adjudicado Total (€)', 'Saldo (€)'];
      const lines = [
        headers.map(escCsv).join(';'),
        ...rowsByFair.map(row => [
          row.fair.name || '',
          row.fair.city || '',
          ...row.rubrics.map(r => (r.adjudicated + r.spent).toFixed(2)),
          row.totalBudget.toFixed(2),
          row.totalCost.toFixed(2),
          row.diff.toFixed(2)
        ].map(escCsv).join(';'))
      ];
      const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Comparativo_Feiras_Rubricas_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      if (toast) toast('Comparativo Multi-Feira exportado para Excel (.csv)');
    };
  }
}

export function openFairDossierImpl(d, r, ctx, targetWindow = null) {
  const { esc, fmtDate, euro, fairBounds, toast } = ctx;
  const f = d.fair, wm = new Map(d.workers.map(x => [String(x.id), x])), sm = new Map(d.suppliers.map(x => [String(x.id), x])), team = d.fair_team.map(x => ({ ...x, worker: wm.get(String(x.workerId)) })).filter(x => x.worker), budget = d.budget.reduce((n, x) => n + Number(x.amount || 0), 0), spent = d.cost.filter(x => x.costStage !== 'Adjudicado').reduce((n, x) => n + Number(x.amount || 0), 0), adjudicated = d.cost.filter(x => x.costStage === 'Adjudicado').reduce((n, x) => n + Number(x.amount || 0), 0), b = fairBounds(f);
  const fmtPhase = value => { if (!value) return '—'; const text = fmtDate(value), m = String(value).match(/[T ](\d{2}:\d{2})/); return m ? `${text} · ${m[1]}` : text }, timeline = [['Antecipação', f.anticipationStart, f.anticipationEnd], ['Montagem', f.buildStart, f.buildEnd], ['Feira', f.eventStart, f.eventEnd], ['Desmontagem', f.dismantleStart, f.dismantleEnd]].filter(([, a, z]) => a || z);
  const section = (title, body) => `<section><h2>${title}</h2>${body}</section>`, table = (headers, rows) => `<table><thead><tr>${headers.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(r => `<tr>${r.map(v => `<td>${esc(v ?? '—')}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${headers.length}">Sem registos.</td></tr>`}</tbody></table>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Dossier - ${esc(f.name || 'Feira')}</title><style>body{font:13px Arial;color:#17202a;margin:0}.page{max-width:1000px;margin:auto;padding:36px}.cover{min-height:900px;display:flex;flex-direction:column;justify-content:space-between;border-bottom:3px solid #111827}.brand{font-size:14px;font-weight:800;letter-spacing:.12em}.cover h1{font-size:42px;margin:30px 0 8px}.muted{color:#64748b}.meta{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.meta div{border:1px solid #e5e7eb;border-radius:8px;padding:12px}.meta small{display:block;color:#64748b;text-transform:uppercase;font-size:10px}.meta b{display:block;margin-top:4px}section{break-inside:avoid;margin:28px 0}h2{font-size:17px;border-bottom:1px solid #cbd5e1;padding-bottom:7px}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border-bottom:1px solid #e5e7eb;padding:8px;text-align:left}th{background:#f8fafc}.summary{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}.summary div{background:#f8fafc;border-radius:8px;padding:10px}.summary b{display:block;font-size:18px}.alert{padding:8px 10px;background:#fff7ed;border-left:4px solid #f97316;margin:5px 0}.ok{padding:8px 10px;background:#ecfdf5;border-left:4px solid #22c55e}@media print{.no-print{display:none}.page{padding:0;max-width:none}.cover{min-height:260mm}@page{size:A4;margin:12mm}}</style></head><body><div class="page"><div class="cover"><div><div class="brand">DOSSIER OPERACIONAL</div><h1>${esc(f.name || 'Feira')}</h1><p class="muted">${esc([f.city, f.country, f.venue].filter(Boolean).join(' · '))}</p></div><div class="meta"><div><small>Operação</small><b>${fmtDate(b.start)} → ${fmtDate(b.end)}</b></div><div><small>Estado</small><b>${esc(f.state || '—')}</b></div><div><small>Preparação</small><b>${r.score}%</b></div></div><p class="muted">Gerado em ${new Date().toLocaleString('pt-PT')}</p></div><div class="no-print" style="padding:16px 0"><button id="dossierPrint">Imprimir / Guardar PDF</button></div>${section('Resumo', `<div class="summary"><div><b>${d.project.length}</b><span>Projetos</span></div><div><b>${team.length}</b><span>Equipa</span></div><div><b>${d.travel.length}</b><span>Viagens</span></div><div><b>${euro(budget)}</b><span>Orçamento</span></div><div><b>${euro(adjudicated + spent)}</b><span>Comprometido</span></div></div>`)}${timeline.length ? section('Timeline', table(['Fase', 'Início', 'Fim'], timeline.map(([name, start, end]) => [name, fmtPhase(start), fmtPhase(end)]))) : ''}${section('Projetos / Stands', table(['Projeto', 'Cliente', 'Pavilhão', 'Stand'], d.project.map(x => [x.projectName || x.name, x.client, x.hall, x.stand])))}${section('Equipa', table(['Nome', 'Função', 'Empresa'], team.map(x => [x.worker.name, x.role || x.worker.role, x.worker.company])))}${section('Viagens', table(['Tipo', 'Data', 'Hora', 'Companhia', 'N.º Voo', 'Origem → Destino', 'Pessoas'], d.travel.map(x => [x.type, fmtDate(x.date), x.time, x.company, String(x.flightNumber || x.flight || '').replace(/^voo\s*/i, '') || '—', x.origin || x.destination ? `${x.origin || '?'} → ${x.destination || '?'}` : '—', (x.workerIds || [x.workerId]).filter(Boolean).map(id => wm.get(String(id))?.name || id).join(', ')])))}${section('Alojamento', table(['Hotel', 'Check-in', 'Check-out', 'Pessoas'], d.accommodation.map(x => [x.hotel, fmtDate(x.checkin), fmtDate(x.checkout), (x.workerIds || []).map(id => wm.get(String(id))?.name || id).join(', ')])))}${section('Orçamento & Custos', table(['Fase', 'Categoria', 'Descrição', 'Fornecedor', 'Valor'], d.cost.map(x => [x.costStage, x.category, x.description, sm.get(String(x.supplierId))?.name || x.vendor, euro(x.amount)])) + `<p><b>Orçamento:</b> ${euro(budget)} · <b>Adjudicado:</b> ${euro(adjudicated)} · <b>Gasto:</b> ${euro(spent)} · <b>Disponível:</b> ${euro(budget - adjudicated - spent)}</p>`)}${section('Tarefas & Requisitos', table(['Tipo', 'Ponto', 'Prazo', 'Estado'], [...d.task.map(x => ['Tarefa', x.title, fmtDate(x.due), x.state]), ...d.requirement.map(x => ['Requisito', x.title, fmtDate(x.due), x.state])]))}${section('Preparação', table(['Critério', 'Estado'], r.preparation.criteria.map(c => [c.label, !c.applicable ? 'Não aplicável' : c.completion === 1 ? 'Concluído' : c.completion === 0 ? 'Por preparar' : Math.round(c.completion * 100) + '%'])) + `<p>Preparação: ${r.score}% · Os critérios não aplicáveis são excluídos do cálculo. Os bloqueios são apresentados separadamente.</p>`)}${section('Situação', r.issues.length ? r.issues.map(x => `<div class="alert">⚠ ${esc(x)}</div>`).join('') : '<div class="ok">✓ Sem bloqueios operacionais detetados.</div>')}</div></body></html>`;
  const w = targetWindow || window.open('about:blank', '_blank'); if (!w) return toast('Não foi possível abrir o dossier.'); w.document.open(); w.document.write(html); w.document.close(); const printButton = w.document.getElementById("dossierPrint"); if (printButton) printButton.onclick = () => w.print(); try { w.focus() } catch {}
}

export async function openRoomPlannerImpl(fid, stayId = '', ctx, openFairDetail) {
  const { $, $$, records, unique, accommodationIds, accommodationRooms, accommodationRoomStats, roomCapacity, esc, fmtDate, modal, closeModal, toast, api } = ctx;
  const [stays, team, workers] = await Promise.all([records('accommodation', { fairId: fid, archived: 'all' }), records('fair_team', { fairId: fid, archived: 'all' }), records('worker', { archived: 'all' })]);
  if (!stays.length) return toast('Cria primeiro um alojamento para esta Feira.');
  const stay = stays.find(x => String(x.id) === String(stayId)) || stays[0], teamIds = new Set(team.map(x => String(x.workerId))), people = workers.filter(w => teamIds.has(String(w.id))), wm = new Map(people.map(x => [String(x.id), x]));
  let state = { ...stay, workerIds: unique(accommodationIds(stay)), rooms: accommodationRooms(stay) };
  modal(`<div class="modal-head"><div><h3>Mapa de quartos · ${esc(stay.hotel || 'Alojamento')}</h3><small>Arrasta pessoas entre a lista e os quartos. SINGLE 1 · TWIN 2 · TRIPLE 3.</small></div><button class="btn" data-close>Fechar</button></div><div class="room-planner"><div class="room-toolbar"><select id="roomStay">${stays.map(x => `<option value="${esc(x.id)}" ${String(x.id) === String(stay.id) ? 'selected' : ''}>${esc(x.hotel || 'Alojamento')} · ${fmtDate(x.checkin)} → ${fmtDate(x.checkout)}</option>`).join('')}</select><div class="actions"><button class="btn" id="roomSuggest">Sugerir quartos</button><button class="btn" data-room-add="SINGLE">+ SINGLE</button><button class="btn" data-room-add="TWIN">+ TWIN</button><button class="btn" data-room-add="TRIPLE">+ TRIPLE</button></div></div><div id="roomPlannerHost"></div><div class="modal-actions"><button class="btn" data-close>Cancelar</button><button class="btn primary" id="roomSave">Guardar mapa de quartos</button></div></div>`);
  const workerChip = (id, roomId = '') => { const w = wm.get(String(id)); return `<span class="room-worker" draggable="true" data-worker-drag="${esc(id)}"><b>${esc(w?.name || 'Trabalhador')}</b><small>${esc(w?.role || '')}</small>${roomId ? `<button data-worker-unassign="${esc(id)}" title="Retirar do quarto">×</button>` : ''}</span>` };
  const moveWorker = (wid, target) => { wid = String(wid || ''); if (!wid) return; state.rooms = state.rooms.map(r => ({ ...r, workerIds: r.workerIds.filter(x => String(x) !== wid) })); if (target !== 'unassigned') { const r = state.rooms.find(x => String(x.id) === String(target)); if (!r) return; if (r.workerIds.length >= roomCapacity(r.type)) { toast('Este quarto já atingiu a capacidade.'); return render() } r.workerIds.push(wid) } render() };
  const render = () => {
    const stats = accommodationRoomStats(state), allPeople = unique(state.workerIds), assigned = new Set(stats.assigned.map(String)), unassigned = allPeople.filter(id => !assigned.has(String(id)));
    $('#roomPlannerHost').innerHTML = `<div class="room-summary"><div><span>Pessoas</span><b>${allPeople.length}</b></div><div><span>Quartos</span><b>${state.rooms.length}</b></div><div><span>Lugares</span><b>${stats.capacity}</b></div><div><span>Sem quarto</span><b class="${unassigned.length ? 'bad' : 'good'}">${unassigned.length}</b></div></div><section class="room-unassigned" data-room-drop="unassigned"><h4>Sem quarto atribuído</h4><div>${unassigned.map(id => workerChip(id)).join('') || '<span class="good">✓ Toda a gente tem quarto.</span>'}</div></section><div class="room-grid">${state.rooms.map((r, i) => { const cap = roomCapacity(r.type), free = cap - r.workerIds.length; return `<article class="room-card ${free < 0 ? 'overbooked' : ''}" data-room-drop="${esc(r.id)}"><header><div><input class="room-label" data-room-label="${esc(r.id)}" value="${esc(r.label || `Quarto ${i + 1}`)}"><span>${esc(r.type)} · ${r.workerIds.length}/${cap}</span></div><button class="icon-btn danger" data-room-remove="${esc(r.id)}">×</button></header><div class="room-occupants">${r.workerIds.map(id => workerChip(id, r.id)).join('') || '<small>Arrasta uma pessoa para aqui.</small>'}</div><div class="room-add-fallback"><select data-room-person="${esc(r.id)}"><option value="">Adicionar pessoa…</option>${unassigned.map(id => `<option value="${esc(id)}">${esc(wm.get(String(id))?.name || 'Trabalhador')}</option>`).join('')}</select><button class="btn" data-room-person-add="${esc(r.id)}" ${free <= 0 ? 'disabled' : ''}>Adicionar</button></div></article>` }).join('') || '<div class="empty">Ainda não há quartos. Usa + SINGLE, + TWIN ou + TRIPLE.</div>'}</div>`;
    $$('[data-worker-drag]').forEach(ch => { ch.ondragstart = e => { e.dataTransfer.setData('text/plain', ch.dataset.workerDrag); e.dataTransfer.effectAllowed = 'move' } });
    $$('[data-room-drop]').forEach(zone => { zone.ondragover = e => { e.preventDefault(); zone.classList.add('drag-over') }; zone.ondragleave = () => zone.classList.remove('drag-over'); zone.ondrop = e => { e.preventDefault(); zone.classList.remove('drag-over'); moveWorker(e.dataTransfer.getData('text/plain'), zone.dataset.roomDrop) } });
    $$('[data-worker-unassign]').forEach(b => b.onclick = () => moveWorker(b.dataset.workerUnassign, 'unassigned'));
    $$('[data-room-remove]').forEach(b => b.onclick = () => { const r = state.rooms.find(x => String(x.id) === String(b.dataset.roomRemove)); if (r?.workerIds.length && !confirm('Este quarto tem pessoas atribuídas. Remover o quarto e deixar essas pessoas sem quarto?')) return; state.rooms = state.rooms.filter(x => String(x.id) !== String(b.dataset.roomRemove)); render() });
    $$('[data-room-label]').forEach(i => i.onchange = () => { const r = state.rooms.find(x => String(x.id) === String(i.dataset.roomLabel)); if (r) r.label = i.value.trim() || r.label });
    $$('[data-room-person-add]').forEach(b => b.onclick = () => { const sel = $(`[data-room-person="${CSS.escape(b.dataset.roomPersonAdd)}"]`); if (sel?.value) moveWorker(sel.value, b.dataset.roomPersonAdd) });
  };
  $$('[data-room-add]').forEach(b => b.onclick = () => { const type = b.dataset.roomAdd, id = `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`; state.rooms.push({ id, type, label: `Quarto ${state.rooms.length + 1}`, workerIds: [] }); render() });
  $('#roomSuggest').onclick = () => { const people = unique(state.workerIds); if (state.rooms.some(r => (r.workerIds || []).length) && !confirm('Substituir o mapa atual por uma sugestão automática?')) return; state.rooms = []; let i = 0, n = 1; while (i < people.length) { const left = people.length - i, type = left === 1 ? 'SINGLE' : left === 3 ? 'TRIPLE' : 'TWIN', cap = roomCapacity(type); state.rooms.push({ id: `room_${Date.now()}_${n}`, type, label: `Quarto ${n}`, workerIds: people.slice(i, i + cap) }); i += cap; n++ } render() };
  $('#roomStay').onchange = () => { closeModal(); openRoomPlannerImpl(fid, $('#roomStay').value, ctx, openFairDetail) };
  $('#roomSave').onclick = async () => { const stats = accommodationRoomStats(state); if (stats.unassigned.length && !confirm(`${__pl(stats.unassigned.length,'pessoa continua','pessoas continuam')} sem quarto. Guardar na mesma?`)) return; await api('/records/accommodation/' + encodeURIComponent(state.id), { method: 'PATCH', json: { ...state, rooms: state.rooms, workerIds: unique(state.workerIds) } }); closeModal(); toast('Mapa de quartos guardado'); openFairDetail(fid) };
  render();
}
