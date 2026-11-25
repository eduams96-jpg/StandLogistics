import { QI_DEFAULT_ADDRESS } from '../transport/adjudication-email.js';
import { openPrintableHtmlWindow } from '../money/export.js';
import { formatMoney, currencySymbol } from '../money/currency.js';

// Folha de Entrega de Processo em A4 para Assinatura dos Montadores
export function generateProcessDeliverySheetHtml({ fair = {}, team = [], workers = [] } = {}) {
  const wm = new Map(workers.map((w) => [String(w.id), w]));
  const teamList = team
    .map((t) => ({
      name: wm.get(String(t.workerId))?.name || 'Trabalhador',
      role: t.role || wm.get(String(t.workerId))?.role || 'Montador',
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt'));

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
    <b>PERÍODO OPERACIONAL:</b> ${
      fair.buildStart ? new Date(fair.buildStart).toLocaleDateString('pt-PT') : '—'
    } até ${fair.dismantleEnd ? new Date(fair.dismantleEnd).toLocaleDateString('pt-PT') : '—'}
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
      ${
        teamList
          .map(
            (tm, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><b>${tm.name}</b></td>
          <td>${tm.role}</td>
          <td></td>
          <td><div class="sign-box"></div></td>
        </tr>
      `,
          )
          .join('') ||
        Array.from(
          { length: 8 },
          (_, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td></td>
          <td><div class="sign-box"></div></td>
        </tr>
      `,
        ).join('')
      }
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
    locale: 'pt-PT',
    title: 'Proposta de Orçamento',
    heading: 'PROPOSTA DE ORÇAMENTO',
    date: 'Data',
    client: 'Cliente',
    fair: 'Feira / Evento',
    stand: 'Stand / Projeto',
    location: 'Local',
    sqm: 'm²',
    greeting: 'Exmos. Senhores,',
    intro:
      'Em primeiro lugar, agradecemos a confiança depositada na nossa empresa para orçamentar este projeto. Apresentamos a nossa melhor proposta de ' +
      'orçamento, de acordo com as especificações fornecidas:',
    total: 'Valor Total da Proposta',
    terms: 'Condições de Pagamento:',
    termLines: [
      '<b>50%</b> — Na adjudicação / confirmação da encomenda.',
      '<b>50%</b> — Na entrega / conclusão da montagem no local.',
    ],
    included: 'Serviços Incluídos:',
    includedItems: [
      'Construção do stand e elementos de carpintaria.',
      'Montagem e Desmontagem completas no local.',
      'Gráficos — impressão de imagens e aplicação de sinalética.',
      'Instalação elétrica e iluminação por spots conforme especificado.',
      'Toda a documentação exigida pela organização da feira, tratada diretamente pela Quality Impact.',
    ],
    excluded: 'Serviços Não Incluídos:',
    excludedItems: [
      'Taxas da organização, consumo elétrico, submissão de aprovações de projeto e requisições de eletricidade ou equivalentes.',
      'Taxas de rigging da organização, pontos de suspensão, Garibaldis, motores ou talhas manuais.',
      'Equipamento audiovisual, plantas e elementos decorativos (orçamentados a pedido).',
      'Certificado de estabilidade estrutural do stand (se exigido pelo recinto).',
    ],
    accept: 'Em caso de aceitação, solicitamos o envio da confirmação assinada para',
    closing: 'Ficamos ao dispor para qualquer esclarecimento adicional.',
    print: '🖨️ Imprimir / Guardar PDF',
  },
  en: {
    locale: 'en-GB',
    title: 'Budget Proposal',
    heading: 'BUDGET PROPOSAL',
    date: 'Date',
    client: 'Client',
    fair: 'Fair / Event',
    stand: 'Stand / Project',
    location: 'Location',
    sqm: 'sqm',
    greeting: 'Dear Sirs,',
    intro:
      'First of all, thank you for trusting us to quote for this project. We hereby submit our best budget proposal according to the specifications provided:',
    total: 'Total Proposal Value',
    terms: 'Terms of Payment:',
    termLines: [
      '<b>50%</b> — Upon adjudication / confirmation of order.',
      '<b>50%</b> — Upon delivery / handover on-site.',
    ],
    included: 'Included Services:',
    includedItems: [
      'Stand construction and carpentry elements.',
      'Stand Setup and complete Dismantling on-site.',
      'Graphic — print images and signage application.',
      'Electrical Installation and spot lighting as specified.',
      'All documentation required by the fair organizer managed directly by Quality Impact.',
    ],
    excluded: 'Services Not Included:',
    excludedItems: [
      'Organizer rates, electrical consumption, submission of project approvals and requisitions for electricity or equivalent.',
      'Organizer rigging rates, suspension points, Garibaldis, Motor Hoists or Manual Hoists.',
      'Audiovisual equipment, plants and decorative items (quoted upon request).',
      'Stand stability structural engineering certificate (if required by venue).',
    ],
    accept: 'In case of acceptance, please send the signed confirmation to',
    closing: 'We remain at your disposal for any clarifications needed.',
    print: '🖨️ Print / Save PDF',
  },
};

const escProposal = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m],
  );

export function generateStandProposalHtml({ fair = {}, project = {}, lang = 'pt' } = {}) {
  const T = QI_PROPOSAL_TEXT[lang] || QI_PROPOSAL_TEXT.pt;
  const e = escProposal;
  const proposalYear = new Date().getFullYear();
  const projectName = project.projectName || project.name || 'Stand';
  const clientName = project.client || T.client;
  const standSize = project.standSize || project.area || '—';
  const fairName = fair.name || T.fair;
  const price = project.budget ? formatMoney(project.budget) : `— ${currencySymbol()}`;
  const list = (items) => items.map((x, i) => `<li>${i + 1}. ${e(x)}</li>`).join('\n    ');

  return (
    `<!doctype html>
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
    .proposal-meta { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px; display: grid; ` +
    `grid-template-columns: 1fr 1fr; gap: 10px; }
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
    ${T.termLines.map((x) => `• ${x}`).join('<br>\n    ')}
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
</html>`
  );
}

export function openProcessDeliverySheet({ fair = {}, team = [], workers = [] } = {}, ctx = {}) {
  const html = generateProcessDeliverySheetHtml({ fair, team, workers });
  return openPrintableHtmlWindow(html, ctx.toast);
}

export function openStandProposalFlow({ fair = {}, projects = [] } = {}, ctx = {}) {
  const { $$, esc, modal, closeModal, toast } = ctx;
  if (!projects.length) return toast?.('Cria primeiro um Stand / Projeto nesta feira.');
  modal(
    `<div class="modal-head"><div><h3>📄 Proposta de Orçamento Stand (Quality Impact)</h3><small>${
      projects.length > 1 ? 'Escolhe o projeto e a língua da proposta:' : 'Escolhe a língua da proposta:'
    }</small></div><button class="btn" data-close>Fechar</button></div><div class="quick-create-grid">${projects
      .map(
        (p) =>
          `<div class="proposal-pick"><b>🏗️ ${esc(p.projectName || p.name || 'Stand')}</b><small>${esc(p.client || 'Cliente')}${
            p.standSize ? ` · ${esc(p.standSize)} m²` : ''
          }</small><div class="actions">` +
          `<button type="button" class="btn primary" data-pick-proj="${esc(p.id)}" data-lang="pt">🇵🇹 Português</button>` +
          `<button type="button" class="btn" data-pick-proj="${esc(p.id)}" data-lang="en">🇬🇧 English</button></div></div>`,
      )
      .join('')}</div>`,
  );
  $$('[data-pick-proj]').forEach((b) => {
    b.onclick = () => {
      const p = projects.find((x) => String(x.id) === String(b.dataset.pickProj));
      closeModal();
      openPrintableHtmlWindow(generateStandProposalHtml({ fair, project: p, lang: b.dataset.lang }), toast);
    };
  });
}
