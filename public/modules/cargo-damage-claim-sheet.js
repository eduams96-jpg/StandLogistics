// Stand Logistics — Auto A4 de Não-Conformidade de Carga (documento imprimível; leva o estilo no próprio HTML).
// O estilo em linha fica aqui de propósito: o documento abre numa janela à parte, sem a folha de estilos da app.

export function formatCargoClaimOfficialSheet({ fair = {}, claim = {}, truck = {} } = {}) {
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  return (
    `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Auto de Não-Conformidade de Carga - ${esc(fair.name || 'Feira')}</title>
  <style>
    body{font:12px/1.4 Arial,sans-serif;color:#0f172a;margin:0;padding:24px}
    .sheet{max-width:820px;margin:auto;border:1px solid #cbd5e1;padding:28px;border-radius:4px}
    .header{display:flex;justify-content:space-between;border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:16px}
    .title{font-size:20px;font-weight:800;color:#b91c1c;margin:0}
    .meta-box{display:grid;grid-template-columns:1fr 1fr;gap:12px;background:#f8fafc;padding:12px;border:1px solid #e2e8f0;margin-bottom:14px;border-radius:4px}
    .meta-item b{display:block;color:#64748b;font-size:10px;text-transform:uppercase}
    .meta-item span{font-size:13px;font-weight:600}
    .alert-box{background:#fef2f2;border:1px solid #fecaca;padding:12px;border-radius:4px;margin-bottom:14px}
    .alert-box b{color:#991b1b;display:block;font-size:13px}
    .sec-title{font-size:12px;font-weight:700;text-transform:uppercase;color:#334155;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin:16px 0 8px}
    .signatures{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:36px;padding-top:14px}
    .sig-line{border-top:1px solid #0f172a;padding-top:6px;font-size:11px}
    @media print{.no-print{display:none}@page{size:A4;margin:12mm}}
  </style>
</head>
<body>
  <div class="sheet">
    <div class="no-print" style="margin-bottom:16px;text-align:right">
      <button onclick="window.print()" style="padding:6px 14px;font-weight:600;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer">🖨️ Imprimir / Guardar PDF</button>
    </div>
    <div class="header">
      <div>
        <h1 class="title">AUTO DE NÃO-CONFORMIDADE E SINISTRO DE TRANSPORTE</h1>
        <small style="color:#64748b;font-weight:700">STAND LOGISTICS · PROCESSO DE RECLAMAÇÃO CMR</small>
      </div>
      <div style="text-align:right">
        <b>Data:</b> ${esc(claim.incidentDate || new Date().toISOString().slice(0, 10))}<br>
        <small>Ref: ${esc(claim.id || 'INC-001')}</small>
      </div>
    </div>

    <div class="meta-box">
      <div class="meta-item"><b>Feira / Destino</b><span>${esc(fair.name || 'Feira')} (${esc(fair.city || '')})</span></div>
      <div class="meta-item"><b>Recinto / Cais de Descarga</b><span>${esc(fair.venue || 'Pavilhão do Recinto')}</span></div>
      <div class="meta-item"><b>Transportadora / Subcontratado</b><span>${esc(claim.carrier || truck.company || '—')}</span></div>
      <div class="meta-item"><b>Matrícula / Viatura</b><span>${esc(claim.plate || truck.plate || '—')}</span></div>
      <div class="meta-item"><b>Guia CMR / Carta de Porte</b><span>${esc(claim.cmrRef || '—')}</span></div>
      <div class="meta-item"><b>Condutor / Motorista</b><span>${esc(claim.driver || truck.driver || '—')}</span></div>
    </div>

    <div class="alert-box">
      <b>TIPO DE OCORRÊNCIA: ${esc(claim.incidentType)}</b>
      <p style="margin:4px 0 0;font-size:12px;color:#7f1d1d">
        ${
          claim.cmrReservationMade
            ? `✓ <b>RESERVA FORMAL REGISTADA NO CMR:</b> ` +
              `"${esc(claim.cmrReservationText || 'Averbadas reservas de danos na cópia da transportadora.')}"`
            : '⚠ SEM RESERVA NO CMR NO ATO DA DESCARGA (Comunicação imediata por via eletrónica).'
        }
      </p>
    </div>

    <div class="sec-title">1. Descrição Pormenorizada dos Danos & Causas Prováveis</div>
    <p
      style="font-size:12px;line-height:1.5;background:#fff;border:1px solid ` +
    `#e2e8f0;padding:10px;border-radius:4px;white-space:pre-wrap">${esc(claim.description || 'Danos observados na abertura do camião.')}</p>

    <div class="sec-title">2. Estruturas e Stands Afetados</div>
    <p style="font-size:12px">${esc(claim.affectedStands || 'Todos os stands transportados nesta viatura.')}</p>

    <div class="sec-title">3. Estimativa de Prejuízo Material / Mão de Obra de Reparação</div>
    <div style="font-size:14px;font-weight:700;color:#0f172a;background:#f8fafc;padding:10px;border:1px solid #e2e8f0">
      Valor Estimado dos Danos: €${(Number(claim.estimatedDamageEuro) || 0).toFixed(2)}
    </div>

    <p style="font-size:10px;color:#64748b;margin-top:20px">
      O presente auto destina-se a instruir o processo de sinistro ao abrigo da Convenção relativa ao Contrato de Transporte ` +
    `Internacional de Mercadorias por Estrada (CMR), para efeitos de regularização junto da seguradora da transportadora.
    </p>

    <div class="signatures">
      <div class="sig-line">
        <b>O Encarregado de Montagem / Recetor no Pavilhão:</b><br><br><br>
        Assinatura: _____________________________________
      </div>
      <div class="sig-line">
        <b>O Motorista / Representante da Transportadora:</b><br><br><br>
        Assinatura: _____________________________________
      </div>
    </div>
  </div>
</body>
</html>`
  );
}
