// Quadro + e-mail de adjudicação desenhado dentro de um contentor (usado no modal e no painel de transporte).
import {
  defaultAdjudicationRows,
  adjudicationTotal,
  adjudicationEmailSubject,
  adjudicationEmailHtml,
  adjudicationOutlookHtml,
  wrapOutlookHtmlDocument,
  readAdjudicationTemplate,
  saveAdjudicationTemplate,
  resetAdjudicationTemplate,
  eur,
  ADJ_FONT,
} from './adjudication-email.js';
import { buildAdjudicationEml, emlFilename } from './adjudication-eml.js';
import { readEmailSignature } from '../email-signature.js';
import { openPrintableHtmlWindow } from '../money/export.js';
import { openEmailDraft } from '../email-draft.js';

let cachedLogoDataUri = '';
let logoFetchPromise = null;

async function ensureCompanyLogoDataUri() {
  if (cachedLogoDataUri) return cachedLogoDataUri;
  if (logoFetchPromise) return logoFetchPromise;
  logoFetchPromise = (async () => {
    try {
      if (typeof fetch !== 'function') return '';
      const res = await fetch('assets/quality-impact-logo.png');
      if (!res.ok) return '';
      const blob = await res.blob();
      const uri = await new Promise((resolve) => {
        const fr = new FileReader();
        fr.onload = () => resolve(typeof fr.result === 'string' ? fr.result : '');
        fr.onerror = () => resolve('');
        fr.readAsDataURL(blob);
      });
      if (uri) cachedLogoDataUri = uri;
      return cachedLogoDataUri;
    } catch {
      return '';
    }
  })();
  return logoFetchPromise;
}

// quote pré-preenche a partir de uma cotação; onConfirm faz a adjudicação. Devolve { save, read }.
export function renderAdjudicationEditor(
  container,
  { fair, quotes = [], quote = null, to: toOpt = '', onConfirm = null, ctx } = {},
) {
  const { esc, toast, api } = ctx;
  const $ = (sel) => container.querySelector(sel);
  const $$ = (sel) => [...container.querySelectorAll(sel)];
  const opts = { quote, to: toOpt, onConfirm };
  const fromQuote = opts.quote
    ? defaultAdjudicationRows({
        fair,
        quotes: [{ ...opts.quote, docType: 'freight_quote', status: 'Adjudicada' }],
      })
    : null;
  let rows =
    fromQuote ||
    (Array.isArray(fair.adjudicationTable) && fair.adjudicationTable.length
      ? fair.adjudicationTable.map((r) => ({ ...r }))
      : defaultAdjudicationRows({ fair, quotes }));
  if (fromQuote && Array.isArray(fair.adjudicationTable)) {
    // mantém datas já preenchidas no quadro guardado
    rows = rows.map((r) => {
      const old = fair.adjudicationTable.find((x) => x.service === r.service) || {};
      return {
        ...r,
        loadDate: old.loadDate || r.loadDate,
        loadTime: old.loadTime || r.loadTime,
        unloadDate: old.unloadDate || r.unloadDate,
        unloadTime: old.unloadTime || r.unloadTime,
      };
    });
  }
  let confirmed = !opts.onConfirm;
  let to = opts.quote?.contactEmail || opts.to || '';
  let subject = adjudicationEmailSubject(fair);
  let signature = readEmailSignature();
  let template = readAdjudicationTemplate();
  let logoSrc = cachedLogoDataUri;
  let previewDirty = false;
  const rowHtml = (r, i) => `<tr data-adj-row="${i}" class="${/import/i.test(r.service) ? 'imp' : 'exp'}">
      <td><select data-adj="service"><option ${r.service === 'Exportação' ? 'selected' : ''}>Exportação</option><option ${r.service === 'Importação' ? 'selected' : ''}>Importação</option>\
</select></td>
      <td><input data-adj="transport" value="${esc(r.transport || '')}"></td>
      <td><div class="adj-when"><input type="date" data-adj="loadDate" value="${esc(r.loadDate || '')}"><input type="time" data-adj="loadTime" value="${esc(r.loadTime || '')}"></div></td>
      <td><div class="adj-when"><input type="date" data-adj="unloadDate" value="${esc(r.unloadDate || '')}"><input type="time" data-adj="unloadTime" value="${esc(r.unloadTime || '')}"></div></td>
      <td><input type="number" step="0.01" min="0" data-adj="price" value="${esc(r.price ?? '')}" placeholder="0.00"></td>
      <td><button type="button" class="icon-btn danger" data-adj-del="${i}" title="Remover linha">×</button></td>
    </tr>`;
  const emailHtml = () => adjudicationEmailHtml({ rows, fair, signature, logoSrc, template, esc });
  const read = () => {
    rows = $$('[data-adj-row]').map((tr) => {
      const o = {};
      tr.querySelectorAll('[data-adj]').forEach((i) => {
        o[i.dataset.adj] = i.dataset.adj === 'price' ? (i.value === '' ? '' : Number(i.value)) : i.value;
      });
      return o;
    });
    to = $('#adjTo').value.trim();
    subject = $('#adjSubject').value.trim();
    return rows;
  };
  const save = async () => {
    read();
    await api('/records/fair/' + encodeURIComponent(fair.id), {
      method: 'PATCH',
      json: { ...fair, adjudicationTable: rows },
    });
    fair.adjudicationTable = rows;
  };
  const render = () => {
    container.innerHTML = `<div class="adj-wrap">
      <div class="adj-head"><b>Quadro de adjudicação</b><div class="actions"><button type="button" class="btn compact" data-adj-add="Exportação">+ Exportação</button><button type="button" \
class="btn compact" data-adj-add="Importação">+ Importação</button></div></div>
      <table class="adj-edit"><thead><tr><th>Serviço</th><th>Transporte</th><th>Data de carga</th><th>Data descarga</th>\
<th>Preço unitário (€)</th><th></th></tr></thead><tbody>${rows.map(rowHtml).join('')}</tbody>
      <tfoot><tr><td colspan="4">Valor total</td><td id="adjTotal">${esc(eur(adjudicationTotal(rows)))}</td><td></td></tr></tfoot></table>
      <div class="adj-mail">
        <div class="adj-mail-fields">
          <label><span>Para</span><input type="email" id="adjTo" value="${esc(to)}" placeholder="email da transportadora"></label>
          <label><span>Assunto</span><input id="adjSubject" value="${esc(subject)}"></label>
        </div>
        <div class="adj-preview" id="adjEmailPreview" contenteditable="true" spellcheck="false">${emailHtml()}</div>
        <details class="adj-sig"><summary>Editar assinatura</summary><textarea id="adjSignature" rows="7">${esc(signature)}</textarea><small>O texto depois de uma linha com "---" sai \
pequeno e cinzento (aviso legal).</small></details>
        <details class="adj-tpl-box"><summary>⚙ Alterar modelo de adjudicação (padrão global)</summary>
          <div class="adj-tpl-grid">
            <small class="tp-note">Ao guardar, este modelo fica gravado como padrão automático para todas as feiras seguintes.</small>
            <label>Texto introdutório (usa {feira} para o nome da feira)
              <textarea id="adjTplIntro" rows="2">${esc(template.intro)}</textarea>
            </label>
            <label>Morada das Nossas Instalações
              <textarea id="adjTplAddress" rows="2">${esc(template.ourAddress)}</textarea>
            </label>
            <label>Notas e condições obrigatórias (uma por linha)
              <textarea id="adjTplNotes" rows="4">${esc(template.notesText)}</textarea>
            </label>
            <label>Texto de fecho
              <textarea id="adjTplClosing" rows="2">${esc(template.closing)}</textarea>
            </label>
            <div class="adj-tpl-actions">
              <button type="button" class="btn compact" id="adjTplReset">Repor padrão</button>
              <button type="button" class="btn compact primary" id="adjTplSave">Guardar modelo</button>
            </div>
          </div>
        </details>
      </div>
      <div class="adj-actions">
        <button type="button" class="btn" id="adjPrintBtn">🖨️ Imprimir / PDF</button>
        <button type="button" class="btn" id="adjSaveBtn">💾 Guardar quadro</button>
        <button type="button" class="btn" id="adjCopyBtn">📋 Copiar e-mail</button>
        <button type="button" class="btn" id="adjEmlBtn" title="Gerar rascunho .eml com formatação e logótipo para abrir no Outlook Desktop">📨 Rascunho Outlook (.eml)</button>
        <button type="button" class="btn primary" id="adjMailBtn">${confirmed ? '✉️ Abrir e-mail' : '✓ Adjudicar e abrir e-mail'}</button>
      </div>
    </div>`;
    const refreshPreview = () => {
      previewDirty = false;
      const pv = $('#adjEmailPreview');
      if (pv) pv.innerHTML = emailHtml();
    };
    const refresh = () => {
      read();
      $('#adjTotal').textContent = eur(adjudicationTotal(rows));
      refreshPreview();
      $$('[data-adj-row]').forEach(
        (tr, i) => (tr.className = /import/i.test(rows[i].service) ? 'imp' : 'exp'),
      );
    };
    const previewEl = $('#adjEmailPreview');
    if (previewEl) previewEl.oninput = () => (previewDirty = true);
    $$('[data-adj]').forEach((i) => {
      i.oninput = refresh;
      i.onchange = refresh;
    });
    $('#adjSignature').oninput = (e) => {
      signature = e.target.value;
      try {
        localStorage.setItem('slEmailSignature', signature);
      } catch {}
      refreshPreview();
    };
    const syncTpl = () => {
      template = {
        intro: $('#adjTplIntro').value,
        ourAddress: $('#adjTplAddress').value,
        notesText: $('#adjTplNotes').value,
        closing: $('#adjTplClosing').value,
      };
      refreshPreview();
    };
    ['#adjTplIntro', '#adjTplAddress', '#adjTplNotes', '#adjTplClosing'].forEach((sel) => {
      if ($(sel)) $(sel).oninput = syncTpl;
    });
    $('#adjTplSave').onclick = () => {
      syncTpl();
      template = saveAdjudicationTemplate(template);
      toast('Modelo de adjudicação guardado');
    };
    $('#adjTplReset').onclick = () => {
      template = resetAdjudicationTemplate();
      $('#adjTplIntro').value = template.intro;
      $('#adjTplAddress').value = template.ourAddress;
      $('#adjTplNotes').value = template.notesText;
      $('#adjTplClosing').value = template.closing;
      refreshPreview();
      toast('Modelo reposto para o padrão');
    };
    $$('[data-adj-add]').forEach(
      (b) =>
        (b.onclick = () => {
          read();
          const base =
            [...rows].reverse().find((r) => r.service === b.dataset.adjAdd) ||
            defaultAdjudicationRows({ fair, quotes }).find((r) => r.service === b.dataset.adjAdd);
          const li = rows.map((r) => r.service).lastIndexOf(b.dataset.adjAdd);
          rows.splice(li >= 0 ? li + 1 : rows.length, 0, { ...base, service: b.dataset.adjAdd });
          render();
        }),
    );
    $$('[data-adj-del]').forEach(
      (b) =>
        (b.onclick = () => {
          read();
          rows.splice(Number(b.dataset.adjDel), 1);
          render();
        }),
    );
    const outlookHtml = () =>
      previewDirty
        ? wrapOutlookHtmlDocument($('#adjEmailPreview').innerHTML)
        : adjudicationOutlookHtml({ rows, fair, signature, logoSrc, template, esc });
    const copyEmail = async () => {
      const html = outlookHtml(),
        text = $('#adjEmailPreview').innerText;
      try {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' }),
          }),
        ]);
        return true;
      } catch {
        try {
          await navigator.clipboard.writeText(text);
        } catch {}
        return false;
      }
    };
    $('#adjSaveBtn').onclick = async () => {
      await save();
      toast('Quadro de adjudicação guardado');
    };
    $('#adjCopyBtn').onclick = async () => {
      read();
      toast(
        (await copyEmail())
          ? 'E-mail copiado com formatação Outlook: cola (Ctrl+V) na mensagem'
          : 'E-mail copiado como texto',
      );
    };
    $('#adjEmlBtn').onclick = async () => {
      read();
      if (!logoSrc) {
        const uri = await ensureCompanyLogoDataUri();
        if (uri) logoSrc = uri;
      }
      const eml = buildAdjudicationEml({
        to,
        subject,
        html: outlookHtml(),
        text: $('#adjEmailPreview').innerText,
        logoDataUri: logoSrc,
      });
      const blob = new Blob([eml], { type: 'message/rfc822' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = emlFilename(subject || `Adjudicacao_${fair.name || 'Feira'}`);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Rascunho Outlook (.eml) descarregado');
    };
    $('#adjMailBtn').onclick = async () => {
      read();
      if (!confirmed) {
        if (
          !confirm(
            `Adjudicar o transporte por ${eur(adjudicationTotal(rows))}? O valor fica no Apuramento de Custos (Camiões).`,
          )
        )
          return;
        try {
          await opts.onConfirm(rows);
        } catch (e) {
          toast('Erro ao adjudicar: ' + (e?.message || e));
          return;
        }
        confirmed = true;
        $('#adjMailBtn').textContent = '✉️ Abrir e-mail';
      }
      await save();
      if (!logoSrc) {
        const uri = await ensureCompanyLogoDataUri();
        if (uri) logoSrc = uri;
      }
      await openEmailDraft({
        to,
        subject,
        html: outlookHtml(),
        text: $('#adjEmailPreview').innerText,
        logoDataUri: logoSrc,
        toast,
      });
    };
    $('#adjPrintBtn').onclick = () => {
      read();
      openPrintableHtmlWindow(
        `<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>${esc(subject)}</title>\
<style>body{margin:0;padding:24px}td,th{-webkit-print-color-adjust:exact;print-color-adjust:exact}.no-print{text-align:right;margin-bottom:12px}@media \
print{.no-print{display:none}@page{size:A4;margin:14mm}}</style></head><body><div class="no-print"><button>🖨️ Imprimir / Guardar PDF</button></div><p style="font:700 13px \
${ADJ_FONT};margin:0 0 12px">Assunto: ${esc(subject)}</p>${$('#adjEmailPreview').innerHTML}</body></html>`,
        toast,
      );
    };
  };
  render();
  if (!logoSrc) {
    ensureCompanyLogoDataUri().then((uri) => {
      if (!uri || !container.isConnected || previewDirty) return;
      logoSrc = uri;
      const pv = $('#adjEmailPreview');
      if (pv) pv.innerHTML = emailHtml();
    });
  }
  return { save, read };
}

// Modal com o quadro + e-mail de adjudicação.
export function openAdjudicationEmailModal(fair, trucks = [], ctx, quotes = [], opts = {}) {
  const { $, esc, modal } = ctx;
  modal(
    `<div class="modal-head"><div><h3>✉️ Adjudicação de Transporte · ${esc(fair.name || 'Feira')}</h3><small>${
      opts.quote
        ? `Cotação de ${esc(opts.quote.carrier || 'transportadora')} — \
confirma os valores e as datas antes de adjudicar.`
        : 'Confirma o quadro; o e-mail atualiza-se sozinho.'
    }</small></div><button class="btn" data-close>Fechar</button></div><div \
id="adjEditorHost"></div>`,
  );
  return renderAdjudicationEditor($('#adjEditorHost'), {
    fair,
    quotes,
    quote: opts.quote,
    to: opts.to,
    onConfirm: opts.onConfirm,
    ctx,
  });
}
