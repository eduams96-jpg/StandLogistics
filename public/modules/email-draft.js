// Abrir um e-mail já preenchido (destinatário, assunto e corpo).
// No programa Desktop: grava um rascunho .eml (HTML + logótipo) e abre-o no programa de e-mail (Outlook).
// No browser, ou se isso falhar: mailto com o corpo em texto simples; a versão formatada fica copiada.
import { buildAdjudicationEml, emlFilename } from './transport/adjudication-eml.js';

// mailto muito longo é cortado por alguns programas de e-mail (limite prático ~2000 caracteres).
const MAILTO_MAX = 1900;

export function mailtoUrl({ to = '', subject = '', text = '' } = {}) {
  const base = `mailto:${encodeURIComponent(String(to || '').trim()).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}`;
  const body = encodeURIComponent(String(text || '').replace(/\r?\n/g, '\r\n'));
  return body && base.length + body.length + 6 <= MAILTO_MAX ? `${base}&body=${body}` : base;
}

async function copyRich(html, text) {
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
}

export async function openEmailDraft({
  to = '',
  subject = '',
  html = '',
  text = '',
  logoDataUri = '',
  toast = () => {},
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  const desktop = win?.standDesktop;
  if (desktop?.openEmailDraft) {
    try {
      const eml = buildAdjudicationEml({ to, subject, html, text, logoDataUri });
      await desktop.openEmailDraft(eml, emlFilename(subject || 'Email'));
      toast('Rascunho aberto no programa de e-mail, já com o texto.');
      return 'eml';
    } catch {
      // segue para o mailto
    }
  }
  await copyRich(html, text);
  const url = mailtoUrl({ to, subject, text });
  if (win) win.location.href = url;
  toast(
    url.includes('&body=')
      ? 'E-mail aberto com o texto. A versão com tabela e logótipo está copiada (Ctrl+V para a usar).'
      : 'Texto longo: está copiado — cola (Ctrl+V) na mensagem nova.',
  );
  return 'mailto';
}
