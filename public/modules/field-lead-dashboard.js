import { isActiveFair } from './fair-status/active.js';
import { __pl } from './fair-page/pl.js';
// Stand Logistics — Painel do Encarregado de Terreno / Modo "Dia de Montagem"

export function buildFieldDayModel({
  fair = {},
  trucks = [],
  transportDocs = [],
  team = [],
  workers = [],
  checklist = [],
  projects = [],
  selectedDate = '',
} = {}) {
  const targetDate = selectedDate || new Date().toISOString().slice(0, 10);
  const wm = new Map((workers || []).map((w) => [String(w.id), w]));

  // 1. Camiões com atividade nesta data (ou todos os camiões da feira se nenhum tiver data)
  const dayTrucks = (trucks || []).filter((t) => !t.archived && (t.date === targetDate || !t.date));

  // 2. Slots de Cais do dia
  const daySlots = (transportDocs || [])
    .filter((d) => !d.archived && (/slot|cais|portao|portaria|vpass/i.test(d.docType || '') || d.gate))
    .filter((d) => d.date === targetDate || !d.date);

  // 3. Empilhadores e Gruas (Handling) do dia
  const dayHandling = (transportDocs || [])
    .filter((d) => !d.archived && (/handling|empilhador|grua|maquinaria/i.test(d.docType || '') || d.tonnage))
    .filter((d) => d.date === targetDate || !d.date);

  // 4. Equipa no Terreno
  const fieldTeam = (team || [])
    .filter((tm) => !tm.archived)
    .map((tm) => {
      const w = wm.get(String(tm.workerId)) || {};
      const role = tm.role || w.role || 'Montador';
      const isLead = /chefe|responsavel|responsável|encarregado|lider|líder/i.test(role);
      return {
        id: tm.id,
        workerId: tm.workerId,
        name: w.name || 'Trabalhador',
        role,
        phone: w.phone || '',
        company: w.company || '',
        isLead,
      };
    })
    .sort((a, b) => (b.isLead ? 1 : 0) - (a.isLead ? 1 : 0));

  // 5. Checklist para o Terreno (Descarga / Montagem / Desmontagem)
  const activeChecklist = (checklist || []).filter((c) => !c.archived);
  const pendingChecklist = activeChecklist.filter((c) => !c.checked);
  const completedChecklist = activeChecklist.filter((c) => c.checked);

  return {
    fairName: fair.name || 'Feira',
    venue: fair.venue || '',
    city: fair.city || '',
    address: fair.address || '',
    selectedDate: targetDate,
    trucks: dayTrucks,
    slots: daySlots,
    handling: dayHandling,
    team: fieldTeam,
    projects: projects || [],
    checklist: activeChecklist,
    pendingChecklistCount: pendingChecklist.length,
    completedChecklistCount: completedChecklist.length,
  };
}

export function formatFieldDayWhatsAppSummary({ fair = {}, model = {} } = {}) {
  const lines = [];
  lines.push(`👷 *RESUMO OPERACIONAL DO DIA — ${fair.name || 'Feira'}*`);
  lines.push(`📅 *Data:* ${model.selectedDate}`);
  lines.push(`📍 *Recinto:* ${[fair.venue, fair.city].filter(Boolean).join(' · ')}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  if (model.trucks.length) {
    lines.push(`🚛 *Camiões Agendados (${model.trucks.length}):*`);
    model.trucks.forEach((t) => {
      lines.push(
        `  • *${t.plate || 'Viatura'}* (${t.company || 'Transporte'}) — ${t.time || 'Hora a conf.'}${t.driver ? ` [Motorista: ${t.driver}]` : ''}`,
      );
    });
  }

  if (model.slots.length) {
    lines.push(`🚪 *Slots de Cais / Portões:*`);
    model.slots.forEach((s) => {
      lines.push(
        `  • *${s.gate || 'Portão'}* / ${s.dock || 'Cais'} (${s.timeSlot || '—'}) Ref: \`${s.bookingRef || s.ref || '—'}\``,
      );
    });
  }

  if (model.handling.length) {
    lines.push(`🏗️ *Empilhadores Reservados:*`);
    model.handling.forEach((h) => {
      lines.push(
        `  • *${h.tonnage || '3.5t'}* às ${h.startTime || '—'} (${h.supplierName || 'Concessionária'})`,
      );
    });
  }

  lines.push(`👥 *Equipa no Pavilhão:* ${model.team.length} montadores`);
  lines.push(`☑️ *Checklist:* ${model.completedChecklistCount}/${model.checklist.length} itens conferidos`);
  lines.push('\n_Bom trabalho e segurança máxima em obra!_');
  return lines.join('\n');
}

export async function openFieldLeadDashboardModal(fid, fairDataFn, ctx) {
  const { $, $$, esc, fmtDate, api, modal, closeModal, toast, openFairDetail } = ctx;
  const d = await fairDataFn(fid);
  if (!d) return toast('Não foi possível carregar os dados da Feira.');
  const fair = d.fair || {};
  let currentDate = new Date().toISOString().slice(0, 10);

  // Se a feira tiver data de montagem no futuro, usa por defeito essa data
  if (fair.buildStart && fair.buildStart > currentDate) {
    currentDate = fair.buildStart.slice(0, 10);
  }

  const renderModal = () => {
    const model = buildFieldDayModel({
      fair,
      trucks: d.truck || [],
      transportDocs: d.fair_transport_doc || [],
      team: d.fair_team || [],
      workers: d.workers || [],
      checklist: d.fair_checklist || [],
      projects: d.project || [],
      selectedDate: currentDate,
    });

    modal(`<div class="modal-head fld-head">
      <div>
        <h3 class="fld-head-title">👷 Painel do Encarregado de Terreno</h3>
        <small class="fld-head-sub">${esc(fair.name || 'Feira')} · Modo Rápido "Dia de Montagem / Obra"</small>
      </div>
      <button class="btn fld-head-close" data-close>Fechar</button>
    </div>

    <div class="fld-bar">
      <div class="fld-date-row">
        <label class="fld-date-label">Dia de Operação:</label>
        <input type="date" id="fieldDayDate" value="${model.selectedDate}" class="fld-date-input">
      </div>
      <div class="fld-bar-actions">
        <button class="btn compact fld-wa-btn" id="fieldShareWaBtn">📲 Resumo WhatsApp</button>
        <button class="btn compact" id="fieldPrintBtn">🖨️ Imprimir Dia</button>
      </div>
    </div>

    <div class="fld-body">
      <!-- 1. Alertas de Cais e Camiões -->
      <div class="fld-grid-cards">
        <!-- Camiões do Dia -->
        <div class="fld-card">
          <div class="fld-card-head">
            <b class="fld-card-title">🚛 Camiões / Chegadas</b>
            <span class="tag">${__pl(model.trucks.length, 'viatura', 'viaturas')}</span>
          </div>
          ${
            model.trucks
              .map(
                (t) => `
            <div class="fld-truck">
              <div class="fld-truck-head">
                <b>${esc(t.company || 'Transporte')}</b>
                <span class="mono-badge fld-plate">${esc(t.plate || 'Sem matrícula')}</span>
              </div>
              <div class="fld-truck-meta">
                ⏱️ ${t.time ? `Previsão: ${t.time}` : 'Hora flexível'} · 👤 ${esc(t.driver || 'Sem condutor atribuído')}
              </div>
              ${t.driverPhone ? `<a href="tel:${esc(t.driverPhone)}" class="fld-call-link">📞 Ligar ${esc(t.driverPhone)}</a>` : ''}
            </div>
          `,
              )
              .join('') || '<p class="fld-empty">Sem camiões registados para esta data.</p>'
          }
        </div>

        <!-- Empilhadores -->
        <div class="fld-card">
          <div class="fld-card-head">
            <b class="fld-card-title">🏗️ Empilhadores</b>
            <span class="tag">${__pl(model.slots.length + model.handling.length, 'registo', 'registos')}</span>
          </div>
          ${model.slots
            .map(
              (s) => `
            <div class="fld-slot">
              <b>🚪 Portão: ${esc(s.gate || 'Portão Principal')} · Descarga: ${esc(s.dock || 'Geral')}</b>
              <div class="fld-slot-meta">
                ⏱️ Slot: ${esc(s.timeSlot || '—')} · Ref: <code>${esc(s.bookingRef || s.ref || '—')}</code>
              </div>
            </div>
          `,
            )
            .join('')}
          ${model.handling
            .map(
              (h) => `
            <div class="fld-handling">
              <b>🚜 Empilhador: ${esc(h.tonnage || '3.5t')}</b>
              <div class="fld-handling-meta">
                Horário: ${esc(h.startTime || '')} - ${esc(h.endTime || '')} · Concessionária: ${esc(h.supplierName || 'Recinto')}
              </div>
            </div>
          `,
            )
            .join('')}
          ${!model.slots.length && !model.handling.length ? '<p class="fld-empty">Sem empilhadores ou horários marcados para este dia.</p>' : ''}
        </div>
      </div>

      <!-- 2. Stands a Montar nesta Feira -->
      <div class="fld-card">
        <b class="fld-card-title-block">📐 Stands em Execução (${model.projects.length})</b>
        <div class="fld-grid-projects">
          ${
            model.projects
              .map(
                (p) => `
            <div class="fld-project">
              <b class="fld-project-name">${esc(p.projectName || p.name || 'Stand')}</b>
              <div class="fld-project-meta">
                🏛️ <b>Hall ${esc(p.hall || '—')}</b> · Stand <b>${esc(p.stand || '—')}</b>
              </div>
              <small class="fld-muted">${esc(p.client || 'Cliente')}</small>
            </div>
          `,
              )
              .join('') || '<p class="fld-empty-plain">Sem projetos associados.</p>'
          }
        </div>
      </div>

      <!-- 3. Equipa no Terreno & Telefones Rápidos -->
      <div class="fld-card">
        <div class="fld-card-head">
          <b class="fld-card-title">👥 Equipa de Montagem (${model.team.length})</b>
        </div>
        <div class="fld-grid-team">
          ${
            model.team
              .map(
                (m) => `
            <div class="fld-member">
              <div>
                <b>${esc(m.name)}</b> ${m.isLead ? '<span class="fld-lead-tag">Líder</span>' : ''}
                <br><small class="fld-muted">${esc(m.role)}</small>
              </div>
              ${m.phone ? `<a href="tel:${esc(m.phone)}" class="btn compact fld-nolink">📞 Ligar</a>` : '<span class="fld-nophone">—</span>'}
            </div>
          `,
              )
              .join('') || '<p class="fld-empty-plain">Sem equipa atribuída à feira.</p>'
          }
        </div>
      </div>

      <!-- 4. Checklist Rápida com 1 Toque -->
      <div class="fld-card">
        <div class="fld-card-head">
          <b class="fld-card-title">☑️ Checklist Operacional de Terreno</b>
          <span style="font-size:11px;font-weight:700;color:${model.pendingChecklistCount ? '#d97706' : '#16a34a'}">
            ${model.completedChecklistCount}/${model.checklist.length} conferidos
          </span>
        </div>
        <div class="fld-list">
          ${
            model.checklist
              .map(
                (c) =>
                  `
            <label
              style="display:flex;align-items:flex-start;gap:8px;background:${c.checked ? '#f0fdf4' : '#fff'};border:1px ` +
                  `solid ${c.checked ? '#bbf7d0' : '#e2e8f0'};padding:8px 10px;border-radius:6px;cursor:pointer;font-size:12px">
              <input type="checkbox" class="field-chk-item fld-chk-input" data-chk-id="${esc(c.id)}" ${c.checked ? 'checked' : ''}>
              <div class="fld-grow">
                <span
                  style="font-weight:${c.checked ? '400' : '600'};text-decoration:${c.checked ? 'line-through' : 'none'};color:${c.checked ? '#64748b' : '#0f172a'}">${esc(c.title || 'Item')}</span>
                <span class="fld-item-meta">${esc(c.stage || 'Montagem')} · ${esc(c.category || 'Geral')} ${c.quantity ? `(${esc(c.quantity)})` : ''}</span>
              </div>
            </label>
          `,
              )
              .join('') || '<p class="fld-empty-plain">Nenhum item na checklist desta feira.</p>'
          }
        </div>
      </div>
    </div>`);

    $('#fieldDayDate').onchange = () => {
      currentDate = $('#fieldDayDate').value;
      renderModal();
    };

    $('#fieldShareWaBtn').onclick = () => {
      const text = formatFieldDayWhatsAppSummary({ fair, model });
      window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(text), '_blank');
    };

    $('#fieldPrintBtn').onclick = () => {
      window.print();
    };

    $$('.field-chk-item').forEach((chk) => {
      chk.onchange = async () => {
        const id = chk.dataset.chkId;
        const target = model.checklist.find((c) => String(c.id) === String(id));
        if (!target) return;
        const checked = chk.checked;
        await api('/records/fair_checklist/' + encodeURIComponent(id), {
          method: 'PATCH',
          json: {
            ...target,
            checked,
            checkedAt: checked ? new Date().toISOString() : '',
          },
        });
        target.checked = checked;
        toast(checked ? '✓ Item conferido' : 'Item marcado como pendente');
        renderModal();
      };
    });
  };

  renderModal();
}

export async function openFieldLeadFromHeader(ctx) {
  const {
    $,
    $$,
    esc,
    fmtDate,
    api,
    records,
    recentEntities,
    fairData,
    modal,
    closeModal,
    toast,
    openFairDetail,
  } = ctx;
  const cur = (ctx.getCurrent ? ctx.getCurrent() : ctx.current) || '';
  const fairs = (await records('fair', { archived: 'all' })).filter(isActiveFair);
  if (!fairs.length) return toast('Cria primeiro uma Feira ativa para abrir o Painel de Terreno.');
  if (cur === 'fairs' && $('#fairFieldDashboardBtn')) return $('#fairFieldDashboardBtn').click();
  if (fairs.length === 1)
    return openFieldLeadDashboardModal(fairs[0].id, fairData, {
      $,
      $$,
      esc,
      fmtDate,
      api,
      modal,
      closeModal,
      toast,
      openFairDetail,
    });
  modal(
    `<div class="modal-head"><div><h3>👷 Painel do Encarregado de Terreno</h3>
      <small>Escolhe a Feira para abrir o Modo "Dia de Montagem / Obra":</small></div><button class="btn"
      data-close>Fechar</button></div><div class="quick-create-grid">${fairs
        .map(
          (f) => `<button
      type="button"
      data-pick-field-fair="${esc(f.id)}"><span>👷</span><b>${esc(f.name)}</b><small>${esc([f.city, f.country, fmtDate(f.buildStart || f.eventStart)].filter(Boolean).join(' · '))}</small></button>`,
        )
        .join('')}</div>`,
  );
  $$('[data-pick-field-fair]').forEach((b) => {
    b.onclick = () => {
      const fid = b.dataset.pickFieldFair;
      closeModal();
      openFieldLeadDashboardModal(fid, fairData, {
        $,
        $$,
        esc,
        fmtDate,
        api,
        modal,
        closeModal,
        toast,
        openFairDetail,
      });
    };
  });
}
