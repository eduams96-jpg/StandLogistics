import { __pl } from './fair-page/pl.js';
export function createActivityPage(ctx) {
  const {
    $,
    $$,
    api,
    unique,
    fmtDate,
    uiFilter,
    setUiFilter,
    paintOnInput,
    modal,
    esc,
    closeModal,
    go,
    openFairDetail,
    workerProfile,
    supplierProfile,
    csvCell,
    downloadText,
  } = ctx;
  function auditValue(v) {
    if (v == null || v === '') return '—';
    if (Array.isArray(v)) return v.join(', ');
    if (typeof v === 'object') return JSON.stringify(v);
    return String(v);
  }
  function auditChanges(a) {
    const before = a.before_state && typeof a.before_state === 'object' ? a.before_state : {},
      after = a.after_state && typeof a.after_state === 'object' ? a.after_state : {},
      keys = unique([...Object.keys(before), ...Object.keys(after)]).filter(
        (k) => !['_rev', 'updatedAt', 'updated_at', 'createdAt', 'created_at'].includes(k),
      );
    return keys
      .filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
      .map((k) => ({ key: k, before: before[k], after: after[k] }));
  }
  async function openAuditTarget(a) {
    const type = String(a.entity_type || '');
    if (type === 'fair') {
      await go('fairs');
      return openFairDetail(a.entity_id);
    }
    if (type === 'worker') {
      await go('workers');
      return workerProfile(a.entity_id);
    }
    if (type === 'supplier') {
      await go('suppliers');
      return supplierProfile(a.entity_id);
    }
    if (type === 'project') {
      await go('projects');
      return;
    }
    if (['task', 'requirement', 'travel', 'accommodation', 'truck', 'contact', 'occurrence'].includes(type)) {
      const x = (
        await api('/records/' + encodeURIComponent(type) + '/' + encodeURIComponent(a.entity_id)).catch(
          () => null,
        )
      )?.item;
      if (x?.fairId) {
        await go('fairs');
        return openFairDetail(x.fairId);
      }
    }
    if (['invoice', 'rfq', 'cost', 'budget'].includes(type)) return go(type);
    if (type === 'attachment') return go('files');
    if (type === 'automation_event') return go('alerts');
    if (type === 'message_template' || type === 'communication_log' || type === 'email')
      return go('communications');
  }
  function showAuditDetail(a) {
    const changes = auditChanges(a);
    modal(
      `<div class="modal-head"><div><h3>Detalhe da alteração</h3><small>${esc(a.user_name || a.user_email || 'Sistema')} · ${esc(
        String(a.created_at || '')
          .replace('T', ' ')
          .slice(0, 19),
      )}</small></div><button class="btn" data-close>Fechar</button></div><div class="audit-detail-meta">
        <span><b>Ação</b>${esc(a.action || '—')}</span><span><b>Entidade</b>${esc(a.entity_type || '—')}</span><span><b>ID</b>${esc(a.entity_id || '—')}</span>
        </div><section class="audit-changes">${
          changes.length
            ? changes
                .map(
                  (c) => `<div>
        <b>${esc(c.key)}</b><span>${esc(auditValue(c.before))}</span><i>→</i><strong>${esc(auditValue(c.after))}</strong>
        </div>`,
                )
                .join('')
            : `<div
        class="empty">Esta ação não tem diferenças de campos para apresentar.</div>`
        }</section><div
        class="modal-actions">${a.entity_id ? '<button class="btn" id="auditOpenEntity">Abrir registo</button>' : ''}<button
        class="btn" data-close>Fechar</button></div>`,
    );
    if ($('#auditOpenEntity'))
      $('#auditOpenEntity').onclick = () => {
        closeModal();
        openAuditTarget(a);
      };
  }
  async function renderActivity() {
    const res = await api('/audit?limit=500'),
      items = res.items || [],
      types = unique(items.map((x) => x.entity_type)).sort(),
      actions = unique(items.map((x) => x.action)).sort(),
      users = unique(items.map((x) => x.user_name || x.user_email).filter(Boolean)).sort();
    $('#view').innerHTML = `<div class="page-head"><div><h3>Atividade</h3>
        <p>Histórico de alterações, utilizadores e ações realizadas no Stand Logistics.</p></div><button
        class="btn" id="activityExport">Exportar CSV</button></div><div class="kpis kpis4 fairs-kpis"><div class="kpi fairs-kpi-btn kpi-active">
        <span>Alterações carregadas</span><b>${items.length}</b></div><div class="kpi fairs-kpi-btn kpi-course">
        <span>Utilizadores</span><b>${users.length}</b></div><div class="kpi fairs-kpi-btn kpi-prep">
        <span>Entidades</span><b>${types.length}</b></div><div class="kpi fairs-kpi-btn kpi-closed"><span>Última atividade</span><b
        class="small-kpi">${items[0] ? fmtDate(items[0].created_at) : '—'}</b><small>${items[0] ? String(items[0].created_at).slice(11, 16) : ''}</small>
        </div></div><div class="toolbar"><input id="activityQ"
        placeholder="Pesquisar ação, entidade, ID ou utilizador..."><select id="activityUser"><option
        value="">Todos os utilizadores</option>${users.map((x) => `<option>${esc(x)}</option>`).join('')}</select>
        <select id="activityType"><option
        value="">Todas as entidades</option>${types.map((x) => `<option>${esc(x)}</option>`).join('')}</select>
        <select id="activityAction"><option
        value="">Todas as ações</option>${actions.map((x) => `<option>${esc(x)}</option>`).join('')}</select>
        <button type="button" class="btn" id="activityClear">Limpar</button>
        </div><div id="activityList" class="activity-timeline"></div>`;
    $('#activityQ').value = uiFilter('activityQ', '');
    $('#activityUser').value = uiFilter('activityUser', '');
    $('#activityType').value = uiFilter('activityType', '');
    $('#activityAction').value = uiFilter('activityAction', '');
    let visible = [];
    const paint = () => {
      const q = $('#activityQ').value.toLowerCase(),
        us = $('#activityUser').value,
        tp = $('#activityType').value,
        ac = $('#activityAction').value;
      setUiFilter('activityQ', $('#activityQ').value);
      setUiFilter('activityUser', us);
      setUiFilter('activityType', tp);
      setUiFilter('activityAction', ac);
      visible = items.filter(
        (a) =>
          (!us || (a.user_name || a.user_email) === us) &&
          (!tp || a.entity_type === tp) &&
          (!ac || a.action === ac) &&
          (!q ||
            `${a.action || ''} ${a.entity_type || ''} ${a.entity_id || ''} ${a.user_name || ''} ${a.user_email || ''}`
              .toLowerCase()
              .includes(q)),
      );
      $('#activityList').innerHTML =
        visible
          .slice(0, 250)
          .map((a) => {
            const changes = auditChanges(a);
            return `<article class="activity-event"><time>${esc(
              String(a.created_at || '')
                .replace('T', ' ')
                .slice(0, 16),
            )}</time><span class="activity-dot"></span><div><div class="activity-event-head">
              <b>${esc(a.action || 'alteração')}</b><span>${esc(a.user_name || a.user_email || 'Sistema')}</span>
              </div>
              <p>${esc(a.entity_type || 'registo')} · <code>${esc(a.entity_id || '')}</code>${changes.length ? ` · ${__pl(changes.length, 'campo alterado', 'campos alterados')}` : ''}</p>
              </div><div class="actions"><button class="btn" data-audit-detail="${a.id}">Detalhes</button>
              </div></article>`;
          })
          .join('') || '<div class="empty">Sem atividade com estes filtros.</div>';
      $$('[data-audit-detail]').forEach(
        (b) =>
          (b.onclick = () =>
            showAuditDetail(items.find((x) => String(x.id) === String(b.dataset.auditDetail)))),
      );
    };
    paintOnInput($('#activityQ'), paint);
    $('#activityUser').onchange = paint;
    $('#activityType').onchange = paint;
    $('#activityAction').onchange = paint;
    if ($('#activityClear'))
      $('#activityClear').onclick = () => {
        $('#activityQ').value = '';
        $('#activityUser').value = '';
        $('#activityType').value = '';
        $('#activityAction').value = '';
        paint();
      };
    $('#activityExport').onclick = () => {
      const rows = [
          ['Data', 'Utilizador', 'Ação', 'Entidade', 'ID', 'Campos alterados'],
          ...visible.map((a) => [
            a.created_at,
            a.user_name || a.user_email || 'Sistema',
            a.action,
            a.entity_type,
            a.entity_id,
            auditChanges(a)
              .map((x) => x.key)
              .join(', '),
          ]),
        ],
        csv = '\ufeff' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
      downloadText(
        `stand-logistics-atividade-${new Date().toISOString().slice(0, 10)}.csv`,
        csv,
        'text/csv;charset=utf-8',
      );
    };
    paint();
  }
  return { renderActivity };
}
