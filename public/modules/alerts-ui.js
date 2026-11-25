import { guardFormSave } from './form-save.js';
import { askText } from './ask-dialog.js';
import { __pl } from './fair-page/pl.js';
export function createAlertsPage(ctx) {
  const {
    $,
    $$,
    api,
    unique,
    fmtDate,
    esc,
    uiFilter,
    setUiFilter,
    paintOnInput,
    toast,
    alertLabel,
    openAutomationTarget,
    modal,
    closeModal,
    getUser,
  } = ctx;

  const digestError = (message) =>
    String(message || '').startsWith('smtp_timeout')
      ? 'O servidor de email não respondeu dentro do prazo. Tenta novamente.'
      : String(message || '');
  async function renderAlerts() {
    const [status, eventsRes] = await Promise.all([
        api('/automations/status'),
        api('/automations/events?status=all'),
      ]),
      events = eventsRes.items || [],
      rules = status.rules || {},
      summary = status.summary || {};
    const types = unique(events.map((x) => x.type)).sort(),
      labels = {
        document: 'Documentação',
        travel: 'Viagens',
        accommodation: 'Alojamento',
        availability: 'Disponibilidade',
        task: 'Tarefas',
        requirement: 'Requisitos',
        rfq: 'RFQ',
        invoice: 'Faturas',
        budget: 'Orçamento',
      };
    const sevOrder = ['critical', 'high', 'medium', 'low'];
    const sevTitles = {
      critical: 'Críticos · Ação imediata',
      high: 'Altos · Prioritários',
      medium: 'Médios · Acompanhar',
      low: 'Baixos · Informativos',
    };
    $('#view').innerHTML =
      `${
        rules.lastDigestStatus
          ? `<div class="card alr-digest-banner">
        <b>Email automático: ${esc(
          {
            sent: 'Enviado',
            sending: 'A enviar',
            failed: 'Falhou',
            uncertain: 'Por confirmar',
            retry_requested: 'Repetição pedida',
          }[rules.lastDigestStatus] || rules.lastDigestStatus,
        )}</b>
        <span>${esc(digestError(rules.lastDigestError))}</span>${
          getUser()?.role === 'admin' && ['failed', 'uncertain'].includes(rules.lastDigestStatus)
            ? '<button class="btn compact" id="automationDigestRetry">Repetir envio</button>'
            : ''
        }</div>`
          : ''
      }<div class="page-head"><div><div class="alr-title-row"><h3>Automações &amp; Alertas</h3>` +
      `<span class="health-badge ${rules.enabled ? '' : 'warn'}">${rules.enabled ? 'ATIVO' : 'PAUSADO'}</span></div>` +
      `<p>${
        rules.enabled
          ? 'Monitorização automática a cada 30 min · prazos, documentação, viagens, alojamento, RFQ, faturas e orçamento.'
          : 'Motor pausado nas regras — usa “Verificar agora” para avaliar manualmente.'
      }</p></div><div class="actions">${
        getUser()?.role === 'admin' ? '<button class="btn" id="automationRules">⚙️ Regras</button>' : ''
      }${getUser()?.role !== 'viewer' ? '<button class="btn primary" id="automationRun">↻ Verificar agora</button>' : ''}</div></div>` +
      `<div class="kpis kpis4 alr-kpis">` +
      `<button type="button" class="kpi alr-kpi-btn" data-alr-quick="open"><span>Abertos</span><b>${summary.open || 0}</b></button>` +
      `<button type="button" class="kpi alr-kpi-btn" data-alr-quick="critical"><span>Críticos / Altos</span><b class="${
        summary.critical ? 'bad' : ''
      }">${summary.critical || 0}</b></button>` +
      `<button type="button" class="kpi alr-kpi-btn" data-alr-quick="snoozed"><span>Adiados</span><b>${
        summary.snoozed || 0
      }</b></button>` +
      `<div class="kpi"><span>Última verificação</span><b class="small-kpi">${
        summary.lastRunAt ? fmtDate(summary.lastRunAt) : '—'
      }</b><small>${summary.lastRunAt ? String(summary.lastRunAt).slice(11, 16) : 'Nunca'}</small></div></div>` +
      `<div class="alr-engine-bar">` +
      `<span class="alr-rule-pill">📄 Docs: ${(rules.horizons || []).join(' / ')}d</span>` +
      `<span class="alr-rule-pill">✓ Tarefas: ${rules.taskDays || 7}d</span>` +
      `<span class="alr-rule-pill">📑 RFQ: ${rules.rfqDays || 7}d</span>` +
      `<span class="alr-rule-pill">🧾 Faturas: ${rules.invoiceDays || 15}d</span>` +
      `<span class="alr-rule-pill">💶 Orçamento: ${rules.budgetWarningPct || 85}%</span>` +
      `<span class="alr-rule-pill">✉️ Email: ${
        status.smtp?.configured ? (rules.autoEmail ? 'automático' : 'pronto') : 'não configurado'
      }</span></div>` +
      `<div class="alr-filter-card"><div class="alr-status-tabs" role="tablist" aria-label="Estado dos alertas">` +
      `<button type="button" class="alr-tab" data-alr-tab="open">Abertos (${summary.open || 0})</button>` +
      `<button type="button" class="alr-tab" data-alr-tab="snoozed">Adiados (${summary.snoozed || 0})</button>` +
      `<button type="button" class="alr-tab" data-alr-tab="resolved">Resolvidos</button>` +
      `<button type="button" class="alr-tab" data-alr-tab="all">Todos</button></div>` +
      `<div class="toolbar alr-toolbar"><input id="autoQ" placeholder="Pesquisar por título, feira ou detalhe...">` +
      `<select id="autoSeverity"><option value="">Todas as severidades</option><option value="critical">Crítico</option>` +
      `<option value="high">Alto</option><option value="medium">Médio</option><option value="low">Baixo</option></select>` +
      `<select id="autoType"><option value="">Todas as categorias</option>${types
        .map((t) => `<option value="${esc(t)}">${esc(labels[t] || t)}</option>`)
        .join('')}</select>` +
      `<select id="autoStatus" class="alr-status-select" aria-label="Estado"><option value="open">Abertos</option>` +
      `<option value="snoozed">Adiados</option><option value="resolved">Resolvidos</option><option value="all">Todos</option></select>` +
      `<span class="alr-result-count" id="alrResultCount"></span></div></div>` +
      `<div id="automationList"></div>`;
    const isSnoozed = (x) =>
      x.status === 'snoozed' && x.snoozedUntil && new Date(x.snoozedUntil) > new Date();
    $('#autoQ').value = uiFilter('autoQ', '');
    $('#autoSeverity').value = uiFilter('autoSeverity', '');
    $('#autoType').value = uiFilter('autoType', '');
    $('#autoStatus').value = uiFilter('autoStatus', 'open');
    const syncTabs = () => {
      const curSt = $('#autoStatus').value;
      $$('[data-alr-tab]').forEach((b) => b.classList.toggle('active', b.dataset.alrTab === curSt));
    };
    const renderCard = (x) =>
      `<article class="alert-card ${esc(x.severity || 'medium')} ${x.status === 'resolved' ? 'resolved' : ''}">` +
      `<span class="alert-severity">${alertLabel(x.severity || 'medium')}</span>` +
      `<div class="alr-card-body"><h4>${esc(x.title || 'Alerta')}</h4>` +
      `<p>${esc(x.meta || '')}${x.dueDate ? ` · prazo ${fmtDate(x.dueDate)}` : ''}${
        isSnoozed(x) ? ` · adiado até ${fmtDate(x.snoozedUntil)}` : ''
      }</p><div class="alr-card-meta"><span class="alr-cat-pill">${esc(
        labels[x.type] || x.type || 'Geral',
      )}</span></div></div><div class="actions">${
        x.fairId || x.workerId
          ? `<button class="btn compact" data-auto-open="${esc(x.id)}">Abrir →</button>`
          : ''
      }${
        getUser()?.role === 'viewer'
          ? ''
          : x.status === 'resolved'
            ? `<button class="btn compact" data-auto-action="reopen|${esc(x.id)}">Reabrir</button>`
            : `<button class="btn compact" data-auto-action="snooze|${esc(x.id)}">Adiar</button>` +
              `<button class="btn compact primary" data-auto-action="resolve|${esc(x.id)}">Resolver</button>`
      }</div></article>`;
    const paint = () => {
      const q = $('#autoQ').value.toLowerCase(),
        sev = $('#autoSeverity').value,
        type = $('#autoType').value,
        st = $('#autoStatus').value;
      setUiFilter('autoQ', $('#autoQ').value);
      setUiFilter('autoSeverity', sev);
      setUiFilter('autoType', type);
      setUiFilter('autoStatus', st);
      syncTabs();
      const xs = events.filter(
        (x) =>
          (st === 'all' || st === 'open'
            ? st === 'all' || (x.status !== 'resolved' && !isSnoozed(x))
            : st === 'snoozed'
              ? isSnoozed(x)
              : x.status === 'resolved') &&
          (!sev || x.severity === sev) &&
          (!type || x.type === type) &&
          `${x.title || ''} ${x.meta || ''}`.toLowerCase().includes(q),
      );
      if ($('#alrResultCount')) $('#alrResultCount').textContent = __pl(xs.length, 'alerta', 'alertas');
      if (!xs.length) {
        $('#automationList').innerHTML = '<div class="empty good">Sem alertas com estes filtros.</div>';
      } else if (sev) {
        $('#automationList').innerHTML = xs.map(renderCard).join('');
      } else {
        const groups = sevOrder
          .map((s) => ({ sev: s, items: xs.filter((x) => (x.severity || 'medium') === s) }))
          .filter((g) => g.items.length > 0);
        const other = xs.filter((x) => !sevOrder.includes(x.severity || 'medium'));
        if (other.length) groups.push({ sev: 'other', items: other });
        $('#automationList').innerHTML = groups
          .map(
            (g) =>
              `<div class="alr-group"><div class="alr-group-head ${g.sev}"><b>${
                sevTitles[g.sev] || 'Outros'
              }</b><span class="alr-group-count">${g.items.length}</span></div>${g.items
                .map(renderCard)
                .join('')}</div>`,
          )
          .join('');
      }
      $$('[data-auto-action]').forEach(
        (b) =>
          (b.onclick = async () => {
            const [action, id] = b.dataset.autoAction.split('|');
            let until = '';
            if (action === 'snooze') {
              const choice = await askText('Adiar quantos dias?', '1');
              if (choice === null) return;
              const days = Math.max(1, Number(choice) || 1);
              until = new Date(Date.now() + days * 864e5).toISOString();
            }
            await api('/automations/events/' + encodeURIComponent(id) + '/action', {
              method: 'POST',
              json: { action, until },
            });
            renderAlerts();
          }),
      );
      $$('[data-auto-open]').forEach(
        (b) =>
          (b.onclick = () =>
            openAutomationTarget(events.find((x) => String(x.id) === String(b.dataset.autoOpen)))),
      );
    };
    paintOnInput($('#autoQ'), paint);
    $('#autoSeverity').onchange = paint;
    $('#autoType').onchange = paint;
    $('#autoStatus').onchange = paint;
    $$('[data-alr-tab]').forEach(
      (b) =>
        (b.onclick = () => {
          $('#autoStatus').value = b.dataset.alrTab;
          paint();
        }),
    );
    $$('[data-alr-quick]').forEach(
      (b) =>
        (b.onclick = () => {
          const mode = b.dataset.alrQuick;
          if (mode === 'critical') {
            $('#autoStatus').value = 'open';
            $('#autoSeverity').value = $('#autoSeverity').value === 'critical' ? '' : 'critical';
          } else {
            $('#autoStatus').value = mode;
            $('#autoSeverity').value = '';
          }
          paint();
        }),
    );
    paint();
    if ($('#automationRun'))
      $('#automationRun').onclick = async () => {
        const b = $('#automationRun');
        b.disabled = true;
        b.textContent = 'A verificar…';
        try {
          await api('/automations/evaluate', { method: 'POST' });
          toast('Verificação concluída');
          renderAlerts();
        } catch (e) {
          toast(e.message);
        }
      };
    if ($('#automationDigestRetry'))
      $('#automationDigestRetry').onclick = async () => {
        if (
          rules.lastDigestStatus === 'uncertain' &&
          !confirm('O envio anterior pode ter sido recebido. Queres repetir?')
        )
          return;
        const button = $('#automationDigestRetry');
        button.disabled = true;
        try {
          const result = await api('/automations/digest-retry', { method: 'POST' });
          toast(result.ok ? 'Resumo processado' : digestError(result.error) || 'Envio por confirmar');
          await renderAlerts();
        } catch (e) {
          toast('Não foi possível repetir o envio: ' + digestError(e.message));
        } finally {
          if (button.isConnected) button.disabled = false;
        }
      };
    if ($('#automationRules')) $('#automationRules').onclick = () => editAutomationRules(rules, status.smtp);
  }
  function editAutomationRules(rules, smtp) {
    const cats = {
      documents: 'Documentação',
      travel: 'Viagens',
      accommodation: 'Alojamento',
      availability: 'Disponibilidade',
      tasks: 'Tarefas',
      requirements: 'Requisitos',
      rfq: 'RFQ',
      invoices: 'Faturas',
      budget: 'Orçamento',
    };
    modal(
      `<div class="modal-head"><div><h3>Regras de automação</h3>
      <small>Define quando o sistema deve chamar a tua atenção.</small></div><button class="btn"
      data-close>Fechar</button></div><form id="automationRulesForm" class="form"><div
      class="automation-presets full"><button type="button" class="btn"
      data-auto-preset="balanced">Equilibrado</button><button type="button" class="btn"
      data-auto-preset="early">Antecipado</button><button type="button" class="btn"
      data-auto-preset="minimal">Minimalista</button><small>Preenche os valores; podes ajustá-los antes de guardar.</small>
      </div>
      <label>Motor<select id="arEnabled"><option value="1" ${rules.enabled ? 'selected' : ''}>Ativo</option>
        <option value="0" ${!rules.enabled ? 'selected' : ''}>Pausado</option></select>
        </label><label>Avisos documentais<input id="arHorizons"
        value="${esc((rules.horizons || [45, 30, 15, 7]).join(', '))}" placeholder="45,30,15,7"></label>
      <label>Tarefas / requisitos (dias)<input id="arTaskDays" type="number" min="0"
        value="${Number(rules.taskDays || 7)}"></label><label>RFQ (dias)<input id="arRfqDays" type="number"
        min="0" value="${Number(rules.rfqDays || 7)}"></label><label>Faturas (dias)<input id="arInvoiceDays"
        type="number" min="0"
        value="${Number(rules.invoiceDays || 15)}"></label><label>Alerta orçamento (%)<input id="arBudget"
        type="number" min="1" max="200" value="${Number(rules.budgetWarningPct || 85)}"></label>
      <label class="full">Categorias<div class="copy-options">${Object.entries(cats)
        .map(
          ([k, v]) =>
            `<label><input type="checkbox" data-ar-cat="${k}" ${rules.categories?.[k] !== false ? 'checked' : ''}> ${v}</label>`,
        )
        .join('')}</div></label>
      <label>Email automático<select id="arEmail" ${smtp?.configured ? '' : 'disabled'}><option value="0"
        ${!rules.autoEmail ? 'selected' : ''}>Desativado</option><option value="1"
        ${rules.autoEmail ? 'selected' : ''}>Ativado</option></select>
        <small>${smtp?.configured ? `SMTP ${esc(smtp.host)} configurado` : 'Configura o SMTP nas Definições para ativar.'}</small></label><label>Hora do resumo<input
        id="arDigestHour" type="number" min="0" max="23"
        value="${Number(rules.digestHour ?? 8)}"></label><label>Resumo semanal por feira<select id="arWeekly"
        ${smtp?.configured ? '' : 'disabled'}><option
        value="0">Desativado</option>${['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta']
          .map(
            (d, i) => `<option
        value="${i + 1}"
        ${rules.weeklyEmail && Number(rules.weeklyDay || 1) === i + 1 ? 'selected' : ''}>${d}-feira</option>`,
          )
          .join('')}</select>
        <small>O que falta em cada feira e prazos dos próximos 14 dias.</small></label><div class="full alr-weekly-row"><button type="button" class="btn"
        id="arWeeklyPreview">Pré-visualizar resumo ` +
        `semanal</button>${smtp?.configured ? '<button type="button" class="btn" id="arWeeklySend">Enviar agora</button>' : ''}${
          rules.lastWeeklyAt ? `<small>Último ` + `envio: ${fmtDate(rules.lastWeeklyAt)}</small>` : ''
        }${
          rules.lastWeeklyStatus === 'failed'
            ? `<small
        class="bad">Falhou: ${esc(digestError(rules.lastWeeklyError))}</small>`
            : ''
        }</div><label
        class="full">Email para receber o resumo automático<input id="arNotifyEmail" type="email"
        value="${esc(rules.notificationEmail || '')}" placeholder="logistica@empresa.pt"></label>
      <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $$('[data-auto-preset]').forEach(
      (b) =>
        (b.onclick = () => {
          const p = {
            balanced: { h: '45, 30, 15, 7', task: 7, rfq: 7, invoice: 15, budget: 90 },
            early: { h: '90, 60, 45, 30, 15, 7', task: 14, rfq: 14, invoice: 30, budget: 80 },
            minimal: { h: '30, 7', task: 3, rfq: 3, invoice: 7, budget: 100 },
          }[b.dataset.autoPreset];
          if (!p) return;
          $('#arHorizons').value = p.h;
          $('#arTaskDays').value = p.task;
          $('#arRfqDays').value = p.rfq;
          $('#arInvoiceDays').value = p.invoice;
          $('#arBudget').value = p.budget;
          toast('Preset aplicado — revê e guarda');
        }),
    );
    $('#automationRulesForm').onsubmit = async (e) => {
      e.preventDefault();
      const categories = {};
      $$('[data-ar-cat]').forEach((x) => (categories[x.dataset.arCat] = x.checked));
      const horizons = $('#arHorizons')
        .value.split(/[,; ]+/)
        .map(Number)
        .filter(Number.isFinite);
      await api('/automations/rules', {
        method: 'PUT',
        json: {
          enabled: $('#arEnabled').value === '1',
          horizons,
          taskDays: Number($('#arTaskDays').value) || 0,
          rfqDays: Number($('#arRfqDays').value) || 0,
          invoiceDays: Number($('#arInvoiceDays').value) || 0,
          budgetWarningPct: Number($('#arBudget').value) || 90,
          categories,
          autoEmail: $('#arEmail').value === '1',
          notificationEmail: $('#arNotifyEmail').value.trim(),
          digestHour: Number($('#arDigestHour').value) || 0,
          weeklyEmail: $('#arWeekly').value !== '0',
          weeklyDay: Number($('#arWeekly').value) || Number(rules.weeklyDay || 1),
        },
      });
      closeModal();
      toast('Regras guardadas');
      await api('/automations/evaluate', { method: 'POST' });
      renderAlerts();
    };
    $('#arWeeklyPreview').onclick = () => previewWeekly(rules, smtp);
    if ($('#arWeeklySend')) $('#arWeeklySend').onclick = () => sendWeekly($('#arWeeklySend'));
    guardFormSave($('#automationRulesForm'), toast);
  }
  async function sendWeekly(button) {
    if (button) button.disabled = true;
    try {
      const r = await api('/automations/weekly-send', { method: 'POST' });
      toast(r.ok ? 'Resumo semanal enviado' : 'Não foi enviado: ' + digestError(r.error));
    } catch (e) {
      toast('Não foi possível enviar: ' + digestError(e.message));
    } finally {
      if (button?.isConnected) button.disabled = false;
    }
  }
  async function previewWeekly(rules, smtp) {
    const r = await api('/automations/weekly-preview');
    modal(
      `<div class="modal-head"><div><h3>Resumo semanal</h3>
        <small>${esc(r.subject || '')}${rules.notificationEmail ? ` · para ${esc(rules.notificationEmail)}` : ''}</small>
        </div><button class="btn" data-close>Fechar</button></div><pre class="weekly-preview alr-weekly-preview">${esc(r.text || '')}</pre>
        <div class="modal-actions"><button class="btn"
        id="weeklyCopy">Copiar ` +
        `texto</button>${smtp?.configured && rules.notificationEmail && getUser()?.role === 'admin' ? '<button class="btn primary" id="weeklySendNow">Enviar agora</button>' : ''}<button
        class="btn" data-close>Fechar</button></div>`,
    );
    $('#weeklyCopy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(r.text || '');
        toast('Resumo copiado');
      } catch {
        toast('Não foi possível copiar');
      }
    };
    if ($('#weeklySendNow')) $('#weeklySendNow').onclick = () => sendWeekly($('#weeklySendNow'));
  }
  return { renderAlerts, editAutomationRules };
}
