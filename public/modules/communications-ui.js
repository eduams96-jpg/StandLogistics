import { __pl } from './fair-page/pl.js';
import { isActiveFair } from './fair-status/active.js';
import { waPhone } from './comm-packs.js';
export function createCommunicationsPage(ctx) {
  const {
    $,
    $$,
    api,
    records,
    unique,
    fmtDate,
    esc,
    uiFilter,
    setUiFilter,
    paintOnInput,
    toast,
    modal,
    closeModal,
    selectOptions,
    csvCell,
    downloadText,
    getUser,
  } = ctx;
  const BUILTIN_MESSAGE_TEMPLATES = [
    {
      id: 'builtin-team',
      name: 'Informação geral da Feira',
      channel: 'both',
      audience: 'worker',
      subject: '{{feira}} · Informação logística',
      body: 'Olá {{nome}},\n\nSegue a informação da {{feira}}.\n📍 {{cidade}}, {{pais}}\n📅 {{data_inicio}} → {{data_fim}}\n\nSe houver alguma alteração aviso-te por aqui.\n\nObrigado.',
    },
    {
      id: 'builtin-travel',
      name: 'Viagem / deslocação',
      channel: 'both',
      audience: 'worker',
      subject: '{{feira}} · Viagem',
      body:
        'Olá {{nome}},\n\nA tua deslocação para a {{feira}} está a ser preparada.\n📍 {{cidade}}, ' +
        '{{pais}}\n📅 {{data_inicio}} → {{data_fim}}\n\nConfirma, por favor, que recebeste esta informação.',
    },
    {
      id: 'builtin-doc',
      name: 'Documento em falta / validade',
      channel: 'both',
      audience: 'worker',
      subject: 'Documentação · {{feira}}',
      body: 'Olá {{nome}},\n\nPara a {{feira}}, precisamos de confirmar/atualizar a tua documentação.\nPor favor, envia o documento em falta ou a versão atualizada assim que possível.\n\nObrigado.',
    },
    {
      id: 'builtin-rfq',
      name: 'Pedido de orçamento',
      channel: 'email',
      audience: 'supplier',
      subject: 'Pedido de orçamento · {{feira}}',
      body:
        'Bom dia,\n\nSolicitamos orçamento para os serviços associados à {{feira}}, em {{cidade}}, ' +
        '{{pais}}.\nDatas previstas: {{data_inicio}} → {{data_fim}}.\n\nAgradecemos o envio da melhor proposta ' +
        'e condições.\n\nCumprimentos,\n{{empresa}}',
    },
    {
      id: 'builtin-reminder',
      name: 'Lembrete de proposta',
      channel: 'email',
      audience: 'supplier',
      subject: 'Lembrete · Pedido de orçamento · {{feira}}',
      body: 'Bom dia,\n\nReforçamos o nosso pedido de orçamento para a {{feira}}.\nAgradecemos, se possível, o envio da proposta com a maior brevidade.\n\nCumprimentos,\n{{empresa}}',
    },
  ];
  function applyMessageTemplate(text, ctx) {
    // Campos ainda vazios (ex.: sem destinatário) não deixam «Olá .» nem espaços antes da pontuação.
    return String(text || '')
      .replace(/{{\s*([a-zA-Z0-9_]+)\s*}}/g, (_, k) => ctx[k] ?? '')
      .replace(/[ \t]+([.,;:!?])/g, '$1');
  }
  async function renderCommunications(scope = null) {
    const opt = scope?.signal ? { signal: scope.signal } : {},
      workspace = await api('/ui/workspace/communications', opt);
    if (scope && !scope.active()) return;
    const {
        fairs = [],
        workers = [],
        suppliers = [],
        team = [],
        config: cfg = null,
        templates: custom = [],
        smtp = { configured: false },
        logs = [],
      } = workspace,
      templates = [...BUILTIN_MESSAGE_TEMPLATES, ...custom];
    const active = fairs
      .filter(isActiveFair)
      .sort((a, b) => String(a.eventStart || '').localeCompare(String(b.eventStart || '')));
    const waCount = logs.filter((x) => x.channel === 'whatsapp').length;
    const mailCount = logs.filter((x) => x.channel === 'mailto' || x.channel === 'smtp').length;
    $('#view').innerHTML = `<div class="page-head"><div><h3>Centro de Comunicação</h3>
        <p>Prepara mensagens para equipa e fornecedores sem voltar a escrever a mesma informação.</p></div>
        <div
        class="actions">${getUser()?.role !== 'viewer' ? '<button class="btn" id="commTemplates">Modelos</button>' : ''}<span
        class="tag">${smtp.configured ? 'SMTP configurado' : 'Email por programa de correio'}</span></div>
        </div>
      <div class="kpis kpis4 fairs-kpis" id="commKpis">
        <button type="button" class="kpi fairs-kpi-btn kpi-active" data-comm-kpi=""><span>Registos de envio</span><b>${logs.length}</b></button>
        <button type="button" class="kpi fairs-kpi-btn kpi-course" data-comm-kpi="whatsapp"><span>WhatsApp</span><b>${waCount}</b></button>
        <button type="button" class="kpi fairs-kpi-btn kpi-prep" data-comm-kpi="email_all"><span>Email (App / SMTP)</span><b>${mailCount}</b></button>
        <div class="kpi fairs-kpi-btn kpi-closed"><span>Modelos disponíveis</span><b>${templates.length}</b></div>
      </div>
      <div class="proc-tabs comm-tabs" role="tablist" aria-label="Modo de envio">${[
        ['packs', 'Pacotes por pessoa'],
        ['free', 'Mensagem livre'],
      ]
        .map(
          ([k, label]) =>
            `<button type="button" role="tab" id="commTab-${k}" data-comm-tab="${k}" aria-controls="commPanel-${k}">${label}</button>`,
        )
        .join('')}</div>
      <div class="communication-layout"><section class="card comm-packs-card" id="commPanel-packs" role="tabpanel"
        aria-labelledby="commTab-packs"><h4>Pacotes por pessoa</h4><p class="muted">Cada pessoa recebe a sua documentação:
        escolhe o que vai para todos e tira ou põe documentos a cada pessoa.</p><div id="commPacksHost"></div></section>
        <section class="card" id="commPanel-free" role="tabpanel" aria-labelledby="commTab-free"><h4>Preparar mensagem</h4><div class="form">
        <label class="full">Feira<select
        id="commFair">${selectOptions(active, active[0]?.id || '', (x) => x.name, 'Selecionar Feira')}</select>
        </label><label>Destinatário<select id="commAudience"><option value="worker">Trabalhador</option>
        <option value="supplier">Fornecedor</option></select></label><label>Pessoa / entidade<select
        id="commRecipient"><option value="">Seleciona primeiro uma Feira</option></select></label><label
        class="full">Modelo<select id="commTemplate">${templates
          .map(
            (t) => `<option
        value="${esc(t.id)}">${esc(t.name)}${t.id.startsWith('builtin-') ? ' · sistema' : ''}</option>`,
          )
          .join('')}</select>
        </label><label class="full">Assunto<input id="commSubject"></label><label
        class="full">Mensagem<textarea id="commBody" rows="14"></textarea></label></div><div
        class="communication-actions">${
          getUser()?.role === 'viewer'
            ? '<span class="tag">Modo consulta · sem ações externas</span>'
            : `<button
        class="btn" id="commCopy">📋 Copiar</button><button class="btn"
        id="commWhatsapp">💬 WhatsApp</button><button class="btn"
        id="commMailto">✉️ Abrir email</button>${smtp.configured ? '<button class="btn primary" id="commSend">Enviar por SMTP</button>' : ''}`
        }</div>
        <small
        class="settings-note">Placeholders disponíveis nos modelos: {{nome}}, {{feira}}, {{cidade}}, {{pais}}, {{data_inicio}}, {{data_fim}}, {{empresa}}, {{email}}, {{telefone}}.</small>
        </section>
        <section class="card"><div class="card-head"><div><h4>Histórico</h4>
          <small>${__pl(logs.length, 'ação', 'ações')}</small></div><button class="btn"
          id="commExport">Exportar</button></div><div class="communication-history-tools"><input
          id="commHistoryQ" placeholder="Pesquisar destinatário ou assunto..."><select
          id="commHistoryChannel"><option value="">Todos os canais</option><option
          value="copy">Cópia</option><option value="whatsapp">WhatsApp</option><option
          value="email_all">Email (app + SMTP)</option><option value="mailto">Email app</option><option
          value="smtp">SMTP</option></select><button type="button" class="btn"
          id="commHistoryClear">Limpar</button></div><div
          class="communication-log" id="communicationHistory"></div></section></div>`;
    const fairMap = new Map(fairs.map((x) => [String(x.id), x])),
      workerMap = new Map(workers.map((x) => [String(x.id), x])),
      supplierMap = new Map(suppliers.map((x) => [String(x.id), x]));
    $('#commHistoryQ').value = uiFilter('commHistoryQ', '');
    $('#commHistoryChannel').value = uiFilter('commHistoryChannel', '');
    let visibleLogs = [];
    const paintHistory = () => {
      const q = $('#commHistoryQ').value.toLowerCase(),
        ch = $('#commHistoryChannel').value;
      setUiFilter('commHistoryQ', $('#commHistoryQ').value);
      setUiFilter('commHistoryChannel', ch);
      $$('#commKpis [data-comm-kpi]').forEach((b) =>
        b.classList.toggle('active', (b.dataset.commKpi || '') === ch),
      );
      visibleLogs = logs.filter(
        (x) =>
          (!ch || (ch === 'email_all' ? x.channel === 'mailto' || x.channel === 'smtp' : x.channel === ch)) &&
          (!q ||
            `${x.recipientName || ''} ${x.to || ''} ${x.subject || ''} ${x.templateName || ''}`
              .toLowerCase()
              .includes(q)),
      );
      $('#communicationHistory').innerHTML =
        visibleLogs
          .slice(0, 80)
          .map(
            (x) =>
              `<div>
                <span>${esc(x.channel || 'mensagem')}</span><b>${esc(x.recipientName || x.to || '')}</b>` +
              `<small>${esc(x.subject || x.templateName || '')} · ${fmtDate(x.createdAt || x.created_at)}</small>` +
              (Array.isArray(x.docs) && x.docs.length
                ? `<small class="comm-log-docs">📎 ${esc(x.docs.join(' · '))}</small>`
                : '') +
              `</div>`,
          )
          .join('') || '<div class="empty">Sem comunicações com estes filtros.</div>';
    };
    paintOnInput($('#commHistoryQ'), paintHistory);
    $('#commHistoryChannel').onchange = paintHistory;
    if ($('#commHistoryClear'))
      $('#commHistoryClear').onclick = () => {
        $('#commHistoryQ').value = '';
        $('#commHistoryChannel').value = '';
        paintHistory();
      };
    $$('#commKpis [data-comm-kpi]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.commKpi || '';
        $('#commHistoryChannel').value = $('#commHistoryChannel').value === k ? '' : k;
        paintHistory();
      };
    });
    $('#commExport').onclick = () => {
      const rows = [
          ['Data', 'Canal', 'Destinatário', 'Contacto', 'Assunto', 'Modelo'],
          ...visibleLogs.map((x) => [
            x.createdAt || x.created_at,
            x.channel,
            x.recipientName,
            x.to,
            x.subject,
            x.templateName,
          ]),
        ],
        csv = '\ufeff' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
      downloadText(
        `stand-logistics-comunicacao-${new Date().toISOString().slice(0, 10)}.csv`,
        csv,
        'text/csv;charset=utf-8',
      );
    };
    paintHistory();
    const recipients = () => {
      const fid = $('#commFair').value,
        aud = $('#commAudience').value;
      if (aud === 'worker') {
        const ids = unique(team.filter((x) => String(x.fairId) === String(fid)).map((x) => x.workerId));
        return ids.map((id) => workerMap.get(String(id))).filter(Boolean);
      }
      return suppliers.filter((x) => !x.archived);
    };
    const fillRecipients = () => {
      const xs = recipients();
      $('#commRecipient').innerHTML =
        `<option value="">Selecionar...</option>` +
        xs.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
      renderMessage();
    };
    const ctx = () => {
      const aud = $('#commAudience').value;
      return messageCtx(
        fairMap.get(String($('#commFair').value)) || {},
        (aud === 'worker' ? workerMap : supplierMap).get(String($('#commRecipient').value)) || {},
        aud,
      );
    };
    function messageCtx(f, r, aud) {
      return {
        nome: r.name || '',
        feira: f.name || '',
        cidade: f.city || '',
        pais: f.country || '',
        data_inicio: fmtDate(f.buildStart || f.eventStart),
        data_fim: fmtDate(f.dismantleEnd || f.eventEnd),
        empresa: cfg?.companyName || '',
        email: r.email || '',
        telefone: r.phone || '',
        _fair: f,
        _recipient: r,
        _audience: aud,
      };
    }
    const currentTemplate = () =>
      templates.find((x) => String(x.id) === String($('#commTemplate').value)) || templates[0] || {};
    const renderMessage = () => {
      const c = ctx(),
        t = currentTemplate();
      $('#commSubject').value = applyMessageTemplate(t.subject || '', c);
      $('#commBody').value = applyMessageTemplate(t.body || '', c);
    };
    $('#commFair').onchange = fillRecipients;
    $('#commAudience').onchange = fillRecipients;
    $('#commRecipient').onchange = renderMessage;
    $('#commTemplate').onchange = () => {
      const t = currentTemplate();
      if (t.audience && t.audience !== $('#commAudience').value) {
        $('#commAudience').value = t.audience;
        fillRecipients();
      } else renderMessage();
    };
    fillRecipients();
    const log = async (channel) => {
      const c = ctx(),
        t = currentTemplate();
      await api('/records/communication_log', {
        method: 'POST',
        json: {
          channel,
          fairId: c._fair?.id || '',
          workerId: c._audience === 'worker' ? c._recipient?.id || '' : '',
          supplierId: c._audience === 'supplier' ? c._recipient?.id || '' : '',
          recipientName: c._recipient?.name || '',
          to: c._recipient?.email || c._recipient?.phone || '',
          subject: $('#commSubject').value,
          templateName: t.name || '',
          createdAt: new Date().toISOString(),
        },
      }).catch(() => {});
    };
    if ($('#commCopy'))
      $('#commCopy').onclick = async () => {
        await navigator.clipboard.writeText($('#commBody').value);
        await log('copy');
        toast('Mensagem copiada');
      };
    if ($('#commWhatsapp'))
      $('#commWhatsapp').onclick = async () => {
        const c = ctx(),
          phone = waPhone(c._recipient?.phone);
        if (!phone) return toast('Este destinatário não tem telefone.');
        await log('whatsapp');
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent($('#commBody').value)}`, '_blank');
      };
    if ($('#commMailto'))
      $('#commMailto').onclick = async () => {
        const c = ctx(),
          email = c._recipient?.email || '';
        if (!email) return toast('Este destinatário não tem email.');
        await log('mailto');
        window.location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent($('#commSubject').value)}&body=${encodeURIComponent($('#commBody').value)}`;
      };
    if ($('#commSend'))
      $('#commSend').onclick = async () => {
        const c = ctx(),
          email = c._recipient?.email || '';
        if (!email) return toast('Este destinatário não tem email.');
        const b = $('#commSend');
        b.disabled = true;
        b.textContent = 'A enviar…';
        try {
          await api('/email/send', {
            method: 'POST',
            json: { to: email, subject: $('#commSubject').value, text: $('#commBody').value },
          });
          await log('smtp');
          toast('Email enviado');
          renderCommunications();
        } catch (e) {
          toast(
            {
              smtp_timeout: 'O servidor de email não respondeu dentro do prazo. Tenta novamente mais tarde.',
              smtp_connection_closed: 'O servidor de email fechou a ligação.',
              smtp_delivery_uncertain:
                'O envio ficou por confirmar. Verifica se foi recebido antes de repetir.',
            }[e.message] || 'Não foi possível enviar: ' + e.message,
          );
          b.disabled = false;
          b.textContent = 'Enviar por SMTP';
        }
      };
    if ($('#commTemplates')) $('#commTemplates').onclick = () => manageMessageTemplates(custom);
    // Separadores «Pacotes por pessoa» · «Mensagem livre» (o ecrã dos pacotes carrega só quando é aberto).
    let packsMounted = false;
    const teamTemplate = templates.find((t) => t.id === 'builtin-team') || {};
    const showTab = (tab) => {
      setUiFilter('commTab', tab);
      $$('[data-comm-tab]').forEach((b) => {
        const on = b.dataset.commTab === tab;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
      });
      $('#commPanel-packs').hidden = tab !== 'packs';
      $('#commPanel-free').hidden = tab !== 'free';
      if (tab !== 'packs' || packsMounted) return;
      packsMounted = true;
      import('./comm-packs-ui.js').then(({ mountCommPacks }) =>
        mountCommPacks($('#commPacksHost'), {
          api,
          esc,
          toast,
          fairs: active,
          uiFilter,
          setUiFilter,
          canSend: getUser()?.role !== 'viewer',
          smtp: !!smtp.configured,
          messageFor: (p, fid) =>
            applyMessageTemplate(
              teamTemplate.body || '',
              messageCtx(fairMap.get(String(fid)) || {}, workerMap.get(String(p.workerId)) || p, 'worker'),
            ),
          onLogged: (entry) => {
            logs.unshift(entry);
            paintHistory();
          },
        }),
      );
    };
    $$('[data-comm-tab]').forEach((b) => {
      b.onclick = () => showTab(b.dataset.commTab);
      b.onkeydown = (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const next = b.dataset.commTab === 'packs' ? 'free' : 'packs';
        showTab(next);
        $(`#commTab-${next}`).focus();
      };
    });
    showTab(uiFilter('commTab', 'packs') === 'free' ? 'free' : 'packs');
  }
  async function manageMessageTemplates(custom) {
    modal(
      `<div class="modal-head"><div><h3>Modelos de comunicação</h3>
        <small>Os modelos de sistema mantêm-se sempre disponíveis.</small></div><button class="btn"
        data-close>Fechar</button></div><div class="actions ux-below-gap"><button
        class="btn primary" id="newMsgTemplate">+ Modelo personalizado</button></div><div
        class="template-picker">${
          custom
            .map(
              (t) => `<div class="message-template-row"><div>
        <b>${esc(t.name)}</b><small>${esc(t.audience || '')} · ${esc(t.channel || 'both')}</small></div><div
        class="actions"><button class="btn" data-msg-edit="${esc(t.id)}">Editar</button><button
        class="btn danger" data-msg-del="${esc(t.id)}">Eliminar</button></div>
        </div>`,
            )
            .join('') || '<div class="empty">Ainda sem modelos personalizados.</div>'
        }</div>`,
    );
    $('#newMsgTemplate').onclick = () => editMessageTemplate();
    $$('[data-msg-edit]').forEach((b) => (b.onclick = () => editMessageTemplate(b.dataset.msgEdit)));
    $$('[data-msg-del]').forEach(
      (b) =>
        (b.onclick = async () => {
          if (confirm('Eliminar este modelo?')) {
            await api('/records/message_template/' + encodeURIComponent(b.dataset.msgDel), {
              method: 'DELETE',
            });
            closeModal();
            renderCommunications();
          }
        }),
    );
  }
  async function editMessageTemplate(id = '') {
    const old = id
      ? (await api('/records/message_template/' + encodeURIComponent(id))).item
      : { name: '', audience: 'worker', channel: 'both', subject: '', body: '' };
    closeModal();
    modal(
      `<div class="modal-head"><h3>${id ? 'Editar' : 'Novo'} modelo</h3><button class="btn"
        data-close>Fechar</button></div><form id="msgTemplateForm" class="form"><label
        class="full">Nome<input id="mtName" value="${esc(old.name || '')}"
        required></label><label>Destinatário<select id="mtAudience"><option value="worker"
        ${old.audience === 'worker' ? 'selected' : ''}>Trabalhador</option><option value="supplier"
        ${old.audience === 'supplier' ? 'selected' : ''}>Fornecedor</option></select>
        </label><label>Canal<select id="mtChannel"><option value="both"
        ${old.channel === 'both' ? 'selected' : ''}>WhatsApp + Email</option><option value="whatsapp"
        ${old.channel === 'whatsapp' ? 'selected' : ''}>WhatsApp</option><option value="email"
        ${old.channel === 'email' ? 'selected' : ''}>Email</option></select></label><label
        class="full">Assunto<input id="mtSubject" value="${esc(old.subject || '')}"></label><label
        class="full">Texto<textarea id="mtBody" rows="12">${esc(old.body || '')}</textarea></label><div
        class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button
        class="btn primary">Guardar</button></div></form>`,
    );
    $('#msgTemplateForm').onsubmit = async (e) => {
      e.preventDefault();
      const data = {
        ...old,
        name: $('#mtName').value.trim(),
        audience: $('#mtAudience').value,
        channel: $('#mtChannel').value,
        subject: $('#mtSubject').value,
        body: $('#mtBody').value,
      };
      if (id)
        await api('/records/message_template/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      else await api('/records/message_template', { method: 'POST', json: data });
      closeModal();
      toast('Modelo guardado');
      renderCommunications();
    };
  }
  return { renderCommunications, manageMessageTemplates, editMessageTemplate };
}
