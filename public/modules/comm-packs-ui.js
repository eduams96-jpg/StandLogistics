// Comunicação › «Pacotes por pessoa» (v0.93 2C): cada pessoa da feira recebe a sua documentação (passes,
// cartões de embarque, voucher do hotel, info da feira…) num PDF, pelo WhatsApp (wa.me só leva o texto: o PDF
// fica gravado/descarregado para o arrastar para a conversa) ou por e-mail (SMTP com anexo, ou rascunho .eml).
import { DOC_KINDS, DOC_KIND_LABELS, packDocLabels, packView, waPhone } from './comm-packs.js';

const NO_PHONE = 'Sem telefone na ficha';
const NO_EMAIL = 'Sem e-mail na ficha';
const ERRORS = {
  pack_too_large_for_email:
    'O pacote tem mais de 20 MB: é grande demais para e-mail. Usa «Preparar» e envia o PDF por outro meio.',
  smtp_not_configured: 'O e-mail por SMTP não está configurado.',
  worker_email_required: NO_EMAIL,
  worker_not_in_fair: 'Esta pessoa já não está nesta feira.',
  smtp_timeout: 'O servidor de email não respondeu dentro do prazo. Tenta novamente mais tarde.',
  smtp_delivery_uncertain: 'O envio ficou por confirmar. Verifica se foi recebido antes de repetir.',
  bad_request: 'Pedido inválido. Atualiza a página e tenta de novo.',
  channel_invalid: 'Forma de envio desconhecida. Atualiza a página e tenta de novo.',
  fair_not_found: 'A feira já não existe.',
  worker_not_found: 'Esta pessoa já não existe na lista de pessoas.',
};
const errText = (e, prefix = 'Não foi possível preparar o pacote') =>
  e?.userText ? e.message : ERRORS[e?.message] || `${prefix}: ${e?.message || e}`;

async function postPack(fairId, workerId, body) {
  let token = '';
  try {
    token = localStorage.getItem('slLiteToken') || '';
  } catch {}
  const r = await fetch(`/api/comm/packs/${encodeURIComponent(fairId)}/${encodeURIComponent(workerId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    let b = {};
    try {
      b = await r.json();
    } catch {}
    throw new Error(b?.error || `HTTP ${r.status}`);
  }
  if (body.channel === 'email') return { json: await r.json() };
  let info = {};
  try {
    info = JSON.parse(decodeURIComponent(r.headers.get('X-Pack-Info') || '%7B%7D'));
  } catch {}
  return { bytes: new Uint8Array(await r.arrayBuffer()), info };
}

function downloadBytes(bytes, name, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ctx: { api, esc, toast, fairs, uiFilter, setUiFilter, canSend, smtp, messageFor(person, fairId), onLogged(entry) }
export function mountCommPacks(host, ctx) {
  const { api, esc, toast, fairs = [], uiFilter, setUiFilter } = ctx;
  const include = new Set(DOC_KINDS);
  // Por pessoa: anexos tirados, «Info da feira» tirada e ficheiros que o servidor saltou no último pacote.
  const per = new Map();
  const st = (id) => {
    if (!per.has(id)) per.set(id, { exclude: new Set(), noInfo: false, skipped: [] });
    return per.get(id);
  };
  let data = { people: [] },
    fairId = '',
    busy = '';
  const saved = uiFilter('cpFair', '');
  fairId = fairs.some((f) => String(f.id) === String(saved)) ? saved : fairs[0]?.id || '';
  host.innerHTML =
    `<div class="cpk-bar"><label class="cpk-fair">Feira<select id="cpFair">` +
    (fairs.length
      ? fairs
          .map(
            (f) =>
              `<option value="${esc(f.id)}"${String(f.id) === String(fairId) ? ' selected' : ''}>${esc(f.name)}</option>`,
          )
          .join('')
      : '<option value="">Sem feiras ativas</option>') +
    `</select></label><div class="cpk-kinds" id="cpKinds" role="group" aria-label="Incluir para todos">` +
    `<span class="cpk-kinds-title">Incluir para todos</span>` +
    DOC_KINDS.map(
      (k) =>
        `<label class="cpk-kind"><input type="checkbox" data-cp-kind="${k}" checked>${esc(DOC_KIND_LABELS[k])}</label>`,
    ).join('') +
    `</div></div><div class="cpk-people" id="cpPeople"><div class="empty">A carregar…</div></div>` +
    `<small class="settings-note">O WhatsApp só recebe o texto: depois de «Preparar», arrasta o PDF para a ` +
    `conversa. No programa Desktop o PDF fica em Ambiente de trabalho › Envios › Feira.</small>`;
  const peopleHost = host.querySelector('#cpPeople');

  const chip = (cls, label, file, btn, title = '') =>
    `<span class="cpk-chip ${cls}"${title ? ` title="${esc(title)}"` : ''}>${esc(label)}` +
    (file ? `<small>${esc(file)}</small>` : '') +
    btn +
    `</span>`;
  const rowHtml = (p) => {
    const s = st(p.workerId);
    const v = packView(p, { include, exclude: s.exclude, noInfo: s.noInfo, skipped: s.skipped });
    const can = ctx.canSend;
    const rm = (id, label) =>
      can
        ? `<button type="button" data-cp-remove="${esc(id)}" aria-label="Tirar ${esc(label)}">×</button>`
        : '';
    const add = (id, label) =>
      can ? `<button type="button" data-cp-add="${esc(id)}" aria-label="Pôr ${esc(label)}">+</button>` : '';
    const chips = [
      v.info ? chip('found info', `✓ ${DOC_KIND_LABELS.info}`, '', rm('info', DOC_KIND_LABELS.info)) : '',
      ...v.found.map((x) => chip('found', `✓ ${x.label}`, x.fileName, rm(x.attId, x.label), x.fileName)),
      include.has('info') && s.noInfo
        ? chip('removed', DOC_KIND_LABELS.info, '', add('info', DOC_KIND_LABELS.info), 'Retirado')
        : '',
      ...v.removed.map((x) => chip('removed', x.label, x.fileName, add(x.attId, x.label), 'Retirado')),
      ...v.missing.map((m) => chip('missing', `! ${m.label} em falta`, '', '', m.reason || 'Sem documento')),
    ].join('');
    const phone = waPhone(p.phone);
    const isBusy = busy === p.workerId;
    const actions = can
      ? `<button type="button" class="btn primary" data-cp-prepare="${esc(p.workerId)}"` +
        (phone
          ? ` title="Gera o PDF e abre o WhatsApp de ${esc(p.name)}"`
          : ` disabled title="${NO_PHONE}"`) +
        `${busy ? ' disabled' : ''}>${isBusy ? 'A preparar…' : '💬 Preparar'}</button>` +
        `<button type="button" class="btn" data-cp-email="${esc(p.workerId)}"` +
        (p.email
          ? ` title="${ctx.smtp ? 'Envia' : 'Abre um rascunho com'} o PDF para ${esc(p.email)}"`
          : ` disabled title="${NO_EMAIL}"`) +
        `${busy ? ' disabled' : ''}>✉ E-mail</button>`
      : '<span class="tag">Modo consulta</span>';
    return (
      `<div class="cpk-row" data-cp-person="${esc(p.workerId)}"><div class="cpk-who"><b>${esc(p.name)}</b>` +
      `<small>${esc([p.phone || 'sem telefone', p.email || 'sem e-mail'].join(' · '))}</small></div>` +
      `<div class="cpk-docs">${chips || '<span class="muted">Nada incluído</span>'}</div>` +
      `<div class="cpk-actions">${actions}</div></div>`
    );
  };
  const paint = () => {
    peopleHost.innerHTML = !fairId
      ? '<div class="empty">Sem feiras ativas.</div>'
      : data.people.length
        ? data.people.map(rowHtml).join('')
        : '<div class="empty">Esta feira ainda não tem equipa nem pessoas em voos ou hotéis.</div>';
  };
  const load = async () => {
    per.clear();
    if (!fairId) return paint();
    peopleHost.innerHTML = '<div class="empty">A carregar…</div>';
    const want = fairId;
    try {
      const b = await api(`/comm/packs/${encodeURIComponent(want)}`);
      if (want !== fairId) return;
      data = b;
    } catch (e) {
      if (want !== fairId) return;
      data = { people: [] };
      toast(errText(e, 'Não foi possível ler os documentos da feira'));
    }
    paint();
  };
  const body = (p, channel) => {
    const s = st(p.workerId);
    return {
      channel,
      include: [...include].filter((k) => !(k === 'info' && s.noInfo)),
      exclude: [...s.exclude],
    };
  };
  const logged = (p, b, info, channel, to) => {
    const items = info?.items || [];
    st(p.workerId).skipped = info?.skipped || [];
    ctx.onLogged?.({
      channel,
      recipientName: p.name,
      to,
      subject: `Documentação — ${data.fair?.name || ''}`,
      templateName: 'Pacote por pessoa',
      docs: packDocLabels({ items }, b.include),
      createdAt: new Date().toISOString(),
    });
    const skipped = info?.skipped || [];
    if (skipped.length) toast(`Ficou de fora: ${skipped.map((x) => `${x.name} (${x.reason})`).join('; ')}`);
  };
  const sentList = (b, info) => {
    const labels = [
      ...(b.include.includes('info') ? [DOC_KIND_LABELS.info] : []),
      ...(info?.items || []).map((x) => x.label),
    ];
    return [...new Set(labels)];
  };
  const run = async (p, fn) => {
    busy = p.workerId;
    paint();
    try {
      await fn();
    } catch (e) {
      toast(errText(e));
    } finally {
      busy = '';
      paint();
    }
  };
  const prepare = (p) => {
    const phone = waPhone(p.phone);
    if (!phone) return toast(NO_PHONE);
    const desktop = window.standDesktop;
    // Fora do Desktop a janela abre já (durante o clique), para o browser não a bloquear depois do PDF.
    const pre = desktop?.openExternal ? null : window.open('about:blank', '_blank');
    if (pre) pre.opener = null;
    return run(p, async () => {
      const b = { ...body(p, 'pdf'), via: 'whatsapp' };
      let res;
      try {
        res = await postPack(fairId, p.workerId, b);
      } catch (e) {
        pre?.close?.();
        throw e;
      }
      let where = '';
      if (desktop?.savePack) {
        const r = await desktop.savePack(res.bytes, data.fair?.name || 'Feira', p.name);
        where = r?.path || '';
      } else downloadBytes(res.bytes, `${p.name || 'Pessoa'}.pdf`, 'application/pdf');
      const list = sentList(b, res.info);
      const text =
        String(ctx.messageFor?.(p, fairId) || '').trim() +
        (list.length ? `\n\nSegue em anexo: ${list.join(', ')}.` : '');
      const url = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
      if (desktop?.openExternal) await desktop.openExternal(url);
      else if (pre && !pre.closed) pre.location.href = url;
      else window.open(url, '_blank', 'noopener');
      logged(p, b, res.info, 'whatsapp', p.phone);
      toast(
        where
          ? `PDF gravado em ${where}. Arrasta-o para a conversa do WhatsApp.`
          : 'PDF descarregado. Arrasta-o para a conversa do WhatsApp.',
      );
    });
  };
  const email = (p) => {
    if (!p.email) return toast(NO_EMAIL);
    return run(p, async () => {
      if (ctx.smtp) {
        const b = body(p, 'email');
        let json;
        try {
          ({ json } = await postPack(fairId, p.workerId, b));
        } catch (e) {
          // Falhas do SMTP chegam com o texto técnico do servidor: fica depois da frase em português.
          throw Object.assign(new Error(errText(e, 'Não foi possível enviar o e-mail')), { userText: true });
        }
        logged(p, b, json, 'smtp', p.email);
        return toast(`E-mail enviado para ${p.email}, com o PDF.`);
      }
      const b = body(p, 'eml');
      const res = await postPack(fairId, p.workerId, b);
      const eml = new TextDecoder().decode(res.bytes);
      const desktop = window.standDesktop;
      let opened = false;
      if (desktop?.openEmailDraft)
        opened = await desktop.openEmailDraft(eml, `${p.name || 'Pessoa'}.eml`).then(
          () => true,
          () => false,
        );
      if (!opened) downloadBytes(res.bytes, `${p.name || 'Pessoa'}.eml`, 'message/rfc822');
      logged(p, b, res.info, 'mailto', p.email);
      toast(
        opened
          ? 'Rascunho aberto no programa de e-mail, com o PDF anexado.'
          : 'Rascunho .eml descarregado: abre-o para enviar o e-mail com o PDF.',
      );
    });
  };

  host.querySelector('#cpFair').onchange = (e) => {
    fairId = e.target.value;
    setUiFilter('cpFair', fairId);
    load();
  };
  host.querySelector('#cpKinds').onchange = (e) => {
    const k = e.target?.dataset?.cpKind;
    if (!k) return;
    if (e.target.checked) include.add(k);
    else include.delete(k);
    paint();
  };
  peopleHost.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const id = b.closest('[data-cp-person]')?.dataset.cpPerson;
    const p = data.people.find((x) => String(x.workerId) === String(id));
    if (!p) return;
    const s = st(p.workerId);
    if (b.dataset.cpRemove) {
      if (b.dataset.cpRemove === 'info') s.noInfo = true;
      else s.exclude.add(b.dataset.cpRemove);
      return paint();
    }
    if (b.dataset.cpAdd) {
      if (b.dataset.cpAdd === 'info') s.noInfo = false;
      else s.exclude.delete(b.dataset.cpAdd);
      return paint();
    }
    if (b.dataset.cpPrepare !== undefined) return prepare(p);
    if (b.dataset.cpEmail !== undefined) return email(p);
  };
  load();
}
