export const DEFAULT_EMAIL_SIGNATURE = `Com os melhores cumprimentos,
Eduardo Machado
Departamento de Logística

Rua da Indústria, Nº 192, Pavilhão 7/8
4620-025 - Lugar de Várzea
Pias – Lousada-Portugal
---
Só imprima esta mensagem se estritamente necessário. O ambiente agradece.
A informação contida neste e-mail e os ficheiros anexos são confidenciais e deverão ser lidos única e exclusivamente pelo indivíduo ou entidade a quem são dirigidos. Se recebeu esta \
comunicação por erro, por favor, informe de imediato o remetente e apague a mensagem e os ficheiros anexos sem os ler, copiar, gravar, distribuir ou divulgar ou fazer qualquer outro uso da \
informação. O correio electrónico via Internet não permite assegurar a confidencialidade ou a correcta recepção das mensagens, pelo que não assumimos qualquer responsabilidade por possíveis \
danos causados.

The information contained in this email, and any attachment and response string, are confidential and may be legally privileged and is intended for the exclusive use of the above named \
addressee. If you receive this communication in error, please notify the sender immediately and delete it, and all its attached documents. If you are not the intended recipient, you are \
expressly prohibited from reading, copying, distributing, disseminating or, in any other way, using any of the information contained. Please note that Internet e-mail guarantees neither the \
confidentiality nor the proper receipt of the message sent, so that we shall not be liable for any damages caused.`;

export function readEmailSignature() {
  try {
    return localStorage.getItem('slEmailSignature') ?? DEFAULT_EMAIL_SIGNATURE;
  } catch {
    return DEFAULT_EMAIL_SIGNATURE;
  }
}

// Assinatura: o que vem antes de "---" fica normal; o aviso legal depois de "---" fica pequeno e cinzento.
const SIG_FONT = "Calibri,'Segoe UI',Arial,sans-serif";
export function signatureHtml(sig = '', esc = (v) => String(v ?? '')) {
  const [main, legal = ''] = String(sig || '').split(/\n-{3,}\n/);
  const lines = esc(main.trim()).replace(/\n/g, '<br>');
  const legalHtml = legal.trim()
    ? `<p style="margin:10pt 0 0 0;font-family:${SIG_FONT};font-size:9px;line-height:1.35;color:#64748b">${esc(
        legal.trim(),
      )
        .replace(
          /\n\n/g,
          `</p><p style="margin:7pt 0 0 0;font-family:${SIG_FONT};font-size:9px;line-height:1.35;color:#64748b">`,
        )
        .replace(/\n/g, '<br>')}</p>`
    : '';
  return `<p style="margin:4pt 0 0 0;font-family:${SIG_FONT};font-size:10pt;line-height:1.4;color:#0f172a">${lines}</p>${legalHtml}`;
}
