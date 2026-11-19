const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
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

    modal(`<div class="modal-head" style="background:#0f172a;color:#fff;border-bottom:none">
      <div>
        <h3 style="color:#fff">👷 Painel do Encarregado de Terreno</h3>
        <small style="color:#94a3b8">${esc(fair.name || 'Feira')} · Modo Rápido "Dia de Montagem / Obra"</small>
      </div>
      <button class="btn" data-close style="color:#fff;border-color:#475569">Fechar</button>
    </div>

    <div style="background:#f1f5f9;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;border-bottom:1px solid #cbd5e1">
      <div style="display:flex;align-items:center;gap:8px">
        <label style="font-weight:700;font-size:12px;color:#334155">Dia de Operação:</label>
        <input type="date" id="fieldDayDate" value="${model.selectedDate}" style="padding:4px 8px;border:1px solid #cbd5e1;border-radius:6px;font-weight:600">
      </div>
      <div style="display:flex;gap:6px">
        <button class="btn compact" id="fieldShareWaBtn" style="background:#16a34a;color:#fff;border:none">📲 Resumo WhatsApp</button>
        <button class="btn compact" id="fieldPrintBtn">🖨️ Imprimir Dia</button>
      </div>
    </div>

    <div style="padding:16px;max-height:75vh;overflow-y:auto;display:grid;gap:14px">
      <!-- 1. Alertas de Cais e Camiões -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px">
        <!-- Camiões do Dia -->
        <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px;box-shadow:0 1px 3px rgba(0,0,0,.05)">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <b style="font-size:13px;color:#0f172a;text-transform:uppercase">🚛 Camiões / Chegadas</b>
            <span class="tag">${__pl(model.trucks.length, 'viatura', 'viaturas')}</span>
          </div>
          ${
            model.trucks
              .map(
                (t) => `
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:8px;margin-bottom:6px;font-size:12px">
              <div style="display:flex;justify-content:space-between">
                <b>${esc(t.company || 'Transporte')}</b>
                <span class="mono-badge" style="background:#e2e8f0;padding:1px 5px;border-radius:4px;font-weight:700">${esc(t.plate || 'Sem matrícula')}</span>
              </div>
              <div style="color:#64748b;margin:4px 0">
                ⏱️ ${t.time ? `Previsão: ${t.time}` : 'Hora flexível'} · 👤 ${esc(t.driver || 'Sem condutor atribuído')}
              </div>
              ${t.driverPhone ? `<a href="tel:${esc(t.driverPhone)}" style="color:#2563eb;text-decoration:none;font-weight:600">📞 Ligar ${esc(t.driverPhone)}</a>` : ''}
            </div>
          `,
              )
              .join('') ||
            '<p style="color:#94a3b8;font-size:12px;margin:8px 0">Sem camiões registados para esta data.</p>'
          }
        </div>

        <!-- Empilhadores -->
        <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px;box-shadow:0 1px 3px rgba(0,0,0,.05)">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <b style="font-size:13px;color:#0f172a;text-transform:uppercase">🏗️ Empilhadores</b>
            <span class="tag">${__pl(model.slots.length + model.handling.length, 'registo', 'registos')}</span>
          </div>
          ${model.slots
            .map(
              (s) => `
            <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:8px;margin-bottom:6px;font-size:12px">
              <b>🚪 Portão: ${esc(s.gate || 'Portão Principal')} · Descarga: ${esc(s.dock || 'Geral')}</b>
              <div style="color:#1e3a8a;margin-top:2px">
                ⏱️ Slot: ${esc(s.timeSlot || '—')} · Ref: <code>${esc(s.bookingRef || s.ref || '—')}</code>
              </div>
            </div>
          `,
            )
            .join('')}
          ${model.handling
            .map(
              (h) => `
            <div style="background:#fefce8;border:1px solid #fef08a;border-radius:6px;padding:8px;margin-bottom:6px;font-size:12px">
              <b>🚜 Empilhador: ${esc(h.tonnage || '3.5t')}</b>
              <div style="color:#854d0e;margin-top:2px">
                Horário: ${esc(h.startTime || '')} - ${esc(h.endTime || '')} · Concessionária: ${esc(h.supplierName || 'Recinto')}
              </div>
            </div>
          `,
            )
            .join('')}
          ${!model.slots.length && !model.handling.length ? '<p style="color:#94a3b8;font-size:12px;margin:8px 0">Sem empilhadores ou horários marcados para este dia.</p>' : ''}
        </div>
      </div>

      <!-- 2. Stands a Montar nesta Feira -->
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px;box-shadow:0 1px 3px rgba(0,0,0,.05)">
        <b style="font-size:13px;color:#0f172a;text-transform:uppercase;display:block;margin-bottom:8px">📐 Stands em Execução (${model.projects.length})</b>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px">
          ${
            model.projects
              .map(
                (p) => `
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:8px;font-size:12px">
              <b style="color:#0f172a;font-size:13px">${esc(p.projectName || p.name || 'Stand')}</b>
              <div style="color:#475569;margin-top:2px">
                🏛️ <b>Hall ${esc(p.hall || '—')}</b> · Stand <b>${esc(p.stand || '—')}</b>
              </div>
              <small style="color:#64748b">${esc(p.client || 'Cliente')}</small>
            </div>
          `,
              )
              .join('') || '<p style="color:#94a3b8;font-size:12px">Sem projetos associados.</p>'
          }
        </div>
      </div>

      <!-- 3. Equipa no Terreno & Telefones Rápidos -->
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px;box-shadow:0 1px 3px rgba(0,0,0,.05)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <b style="font-size:13px;color:#0f172a;text-transform:uppercase">👥 Equipa de Montagem (${model.team.length})</b>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:6px">
          ${
            model.team
              .map(
                (m) => `
            <div style="display:flex;justify-content:space-between;align-items:center;background:#f8fafc;border:1px solid #e2e8f0;padding:6px 10px;border-radius:6px;font-size:12px">
              <div>
                <b>${esc(m.name)}</b> ${m.isLead ? '<span style="background:#dbeafe;color:#1e40af;font-size:10px;padding:1px 4px;border-radius:3px">Líder</span>' : ''}
                <br><small style="color:#64748b">${esc(m.role)}</small>
              </div>
              ${m.phone ? `<a href="tel:${esc(m.phone)}" class="btn compact" style="text-decoration:none">📞 Ligar</a>` : '<span style="color:#cbd5e1;font-size:11px">—</span>'}
            </div>
          `,
              )
              .join('') || '<p style="color:#94a3b8;font-size:12px">Sem equipa atribuída à feira.</p>'
          }
        </div>
      </div>

      <!-- 4. Checklist Rápida com 1 Toque -->
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px;box-shadow:0 1px 3px rgba(0,0,0,.05)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <b style="font-size:13px;color:#0f172a;text-transform:uppercase">☑️ Checklist Operacional de Terreno</b>
          <span style="font-size:11px;font-weight:700;color:${model.pendingChecklistCount ? '#d97706' : '#16a34a'}">
            ${model.completedChecklistCount}/${model.checklist.length} conferidos
          </span>
        </div>
        <div style="display:grid;gap:6px">
          ${
            model.checklist
              .map(
                (c) =>
                  `
            <label
              style="display:flex;align-items:flex-start;gap:8px;background:${c.checked ? '#f0fdf4' : '#fff'};border:1px ` +
                  `solid ${c.checked ? '#bbf7d0' : '#e2e8f0'};padding:8px 10px;border-radius:6px;cursor:pointer;font-size:12px">
              <input type="checkbox" class="field-chk-item" data-chk-id="${esc(c.id)}" ${c.checked ? 'checked' : ''} style="margin-top:2px;cursor:pointer">
              <div style="flex:1">
                <span
                  style="font-weight:${c.checked ? '400' : '600'};text-decoration:${c.checked ? 'line-through' : 'none'};color:${c.checked ? '#64748b' : '#0f172a'}">${esc(c.title || 'Item')}</span>
                <span style="color:#94a3b8;font-size:11px;display:block">${esc(c.stage || 'Montagem')} · ${esc(c.category || 'Geral')} ${c.quantity ? `(${esc(c.quantity)})` : ''}</span>
              </div>
            </label>
          `,
              )
              .join('') || '<p style="color:#94a3b8;font-size:12px">Nenhum item na checklist desta feira.</p>'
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
  const fairs = (await records('fair', { archived: 'all' })).filter((f) => !f.archived && !f.isClosed);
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
