import { extractPhaseDays } from './fair-form-helpers.js';
import { __pl } from './fair-page/pl.js';
import { missionInstructionsAndDocsTabHtml, bindInstructionsAndDocsTab } from './fair-sheet-docs.js';
// Stand Logistics — Clonagem de Stand na Mesma Feira & Ficha de Feira Unificada (.html offline / PDF / WhatsApp / Docs)

export async function cloneProjectWithBudgets(projectId, fairId, opts = {}, api) {
  const srcProj = opts.sourceProject || (await api('/records/project/' + encodeURIComponent(projectId))).item;
  if (!srcProj) throw new Error('project_not_found');

  const copyProj = {
    ...srcProj,
    id: undefined,
    fairId: fairId || srcProj.fairId,
    projectName: String(
      opts.projectName || `${srcProj.projectName || srcProj.name || 'Stand'} · Cópia`,
    ).trim(),
    client: opts.client !== undefined ? String(opts.client).trim() : srcProj.client || '',
    hall: opts.hall !== undefined ? String(opts.hall).trim() : srcProj.hall || '',
    stand: opts.stand !== undefined ? String(opts.stand).trim() : srcProj.stand || '',
    notes: opts.notes !== undefined ? String(opts.notes).trim() : srcProj.notes || '',
  };
  delete copyProj.createdAt;
  delete copyProj.updatedAt;

  const createdProj = (await api('/records/project', { method: 'POST', json: copyProj })).item;
  let clonedBudgets = 0;

  if (opts.cloneBudgets !== false) {
    const budgets = opts.budgets
      ? opts.budgets.filter((b) => !b.archived && String(b.projectId) === String(projectId))
      : (await api('/records/budget?projectId=' + encodeURIComponent(projectId))).items || [];

    await Promise.all(
      budgets.map((b) => {
        const copyB = {
          ...b,
          id: undefined,
          fairId: createdProj.fairId,
          projectId: createdProj.id,
        };
        delete copyB.createdAt;
        delete copyB.updatedAt;
        clonedBudgets++;
        return api('/records/budget', { method: 'POST', json: copyB });
      }),
    );
  }

  return { project: createdProj, clonedBudgets };
}

export async function openCloneStandModal(projectId, fid, fairDataFn, ctx) {
  const { $, esc, api, modal, closeModal, toast, openFairDetail } = ctx;
  const d = await fairDataFn(fid);
  const src =
    (d.project || []).find((p) => String(p.id) === String(projectId)) ||
    (await api('/records/project/' + encodeURIComponent(projectId))).item;
  if (!src) return toast('Stand não encontrado.');
  const linkedBudgets = (d.budget || []).filter(
    (b) => !b.archived && String(b.projectId) === String(projectId),
  );

  modal(`
    <div class="modal-head">
      <div>
        <h3>📐 Duplicar Stand / Projeto na Feira</h3>
        <small>Cria rapidamente outro stand em <b>${esc(d.fair?.name || 'Feira')}</b> copiando a estrutura de orçamento.</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>
    <form id="cloneStandForm" class="form">
      <label class="full">
        <span>Nome do Novo Stand / Projeto</span>
        <input id="csName" value="${esc(`${src.projectName || src.name || 'Stand'} · Stand 2`)}" required>
      </label>
      <label>
        <span>Cliente</span>
        <input id="csClient" value="${esc(src.client || '')}">
      </label>
      <label>
        <span>Pavilhão (Hall)</span>
        <input id="csHall" value="${esc(src.hall || '')}">
      </label>
      <label>
        <span>N.º Stand</span>
        <input id="csStand" value="${esc(src.stand || '')}" placeholder="Ex: B14">
      </label>
      <label class="fob-clone-budgets">
        <input type="checkbox" id="csCloneBudgets" checked>
        <span>Copiar <b>${__pl(linkedBudgets.length, 'linha', 'linhas')} de orçamento</b> deste Stand</span>
      </label>
      <div class="modal-actions full">
        <button type="button" class="btn" data-close>Cancelar</button>
        <button class="btn primary">📐 Duplicar Stand Agora</button>
      </div>
    </form>
  `);

  $('#cloneStandForm').onsubmit = async (e) => {
    e.preventDefault();
    const res = await cloneProjectWithBudgets(
      projectId,
      fid,
      {
        sourceProject: src,
        budgets: d.budget || [],
        projectName: $('#csName').value,
        client: $('#csClient').value,
        hall: $('#csHall').value,
        stand: $('#csStand').value,
        cloneBudgets: $('#csCloneBudgets').checked,
      },
      api,
    );
    closeModal();
    toast(
      `Stand "${res.project.projectName}" duplicado (${__pl(res.clonedBudgets, 'orçamento copiado', 'orçamentos copiados')})!`,
    );
    if (openFairDetail) openFairDetail(fid);
  };
}

// Secções da Mala (usadas no ficheiro .html e na janela da aplicação, para mostrarem sempre o mesmo)
export function briefcaseSectionsHtml(
  d = {},
  { esc = (v) => String(v ?? ''), fmtDate = (v) => v || '—' } = {},
) {
  const f = d.fair || {};
  const wm = new Map((d.workers || []).map((w) => [String(w.id), w]));
  const projects = d.project || [];
  const team = (d.fair_team || []).map((t) => ({ ...t, worker: wm.get(String(t.workerId)) || {} }));
  const isLeader = (x) =>
    /(chefe|respons[aá]vel|l[ií]der|gestor|coordenador)/i.test(String(x.role || x.worker?.role || ''));
  const orderedTeam = [...team.filter(isLeader), ...team.filter((x) => !isLeader(x))];
  const travels = d.travel || [];
  const stays = d.accommodation || [];
  const trucks = d.truck || [];
  const docsAll = d.fair_transport_doc || [];
  const cars = docsAll.filter(
    (v) => v.docType === 'support_van' && /aluguer/i.test(String(v.ownership || '')),
  );
  const accessDocs = docsAll.filter(
    (td) =>
      td.docType !== 'freight_quote' &&
      !(td.docType === 'support_van' && /aluguer/i.test(String(td.ownership || ''))),
  );
  const checklist = d.fair_checklist || [];
  const contacts = d.contact || [];
  const names = (ids) =>
    (ids || [])
      .filter(Boolean)
      .map((id) => esc(wm.get(String(id))?.name || id))
      .join(', ') || '—';
  const hours = (r) => [r.startTime, r.endTime].filter(Boolean).join(' – ');
  const phaseCard = (title, days, placeholder = 'horário por definir') => {
    const rows = days.filter((r) => r.date);
    return `<div class="card"><b>${title}</b>${
      rows.length
        ? `<ul>${rows
            .map(
              (r) => `<li>
      <span>${fmtDate(r.date)}</span>${hours(r) || placeholder ? `<em>${esc(hours(r) || placeholder)}</em>` : ''}</li>`,
            )
            .join('')}</ul>`
        : '<p class="muted">Sem datas</p>'
    }</div>`;
  };
  const eventDays = f.eventStart
    ? [
        { date: String(f.eventStart).slice(0, 10), startTime: '', endTime: '' },
        ...(f.eventEnd && String(f.eventEnd).slice(0, 10) !== String(f.eventStart).slice(0, 10)
          ? [{ date: String(f.eventEnd).slice(0, 10), startTime: '', endTime: '' }]
          : []),
      ]
    : [];
  const rooms = stays.flatMap((s) => {
    const list = (s.rooms || []).length ? s.rooms : [{ label: '—', type: '', workerIds: s.workerIds || [] }];
    return list.map((r, i) => ({ s, r, first: i === 0, span: list.length }));
  });

  return {
    counts: {
      projects: projects.length,
      team: team.length,
      travel: travels.length + stays.length + cars.length,
      trucks: trucks.length + accessDocs.length,
      docs: (d.files || []).length,
    },
    stands: `
    <h2>Datas e horários</h2>
    <div class="grid">
      ${phaseCard('Antecipação', extractPhaseDays(f, 'anticipation', 'anticipationStart', 'anticipationEnd'))}
      ${phaseCard('Montagem', extractPhaseDays(f, 'build', 'buildStart', 'buildEnd'))}
      ${phaseCard('Feira', eventDays, '')}
      ${phaseCard('Desmontagem', extractPhaseDays(f, 'dismantle', 'dismantleStart', 'dismantleEnd'))}
    </div>
    ${
      f.missionInstructions
        ? `<h2>📝 Instruções Específicas da Feira</h2><div class="instr-box"><p>${esc(f.missionInstructions).replace(/\n/g, '<br>')}</p></div>`
        : ''
    }
    <h2>Stands / Projetos (${projects.length})</h2>
    <table>
      <thead><tr><th>Stand / Projeto</th><th>Cliente</th><th>Pavilhão</th><th>N.º Stand</th><th>Notas</th></tr></thead>
      <tbody>
        ${
          projects.length
            ? projects
                .map(
                  (p) => `<tr><td><b>${esc(p.projectName || p.name || 'Stand')}</b>
          </td><td>${esc(p.client || '—')}</td><td>${esc(p.hall || '—')}</td><td><b>${esc(p.stand || '—')}</b>
          </td><td>${esc(p.notes || '—')}</td>
          </tr>`,
                )
                .join('')
            : '<tr><td colspan="5">Sem stands registados.</td></tr>'
        }
      </tbody>
    </table>${
      checklist.length
        ? `<h2>Checklist de Carga &amp; Material (${checklist.length})</h2>
    <table><thead><tr><th>Fase</th><th>Categoria</th><th>Item</th><th>Qtd</th><th>Estado</th></tr></thead><tbody>
    ${checklist
      .map(
        (c) =>
          `<tr><td>${esc(c.stage || 'Geral')}</td><td>${esc(c.category || '—')}</td>` +
          `<td><b>${esc(c.title || '—')}</b>${c.notes ? `<br><small>${esc(c.notes)}</small>` : ''}</td>` +
          `<td>${esc(c.quantity || '—')}</td><td>${c.checked ? '☑ Conferido' : '☐ Pendente'}</td></tr>`,
      )
      .join('')}</tbody></table>`
        : ''
    }`,
    team: `
    ${
      orderedTeam.some(isLeader)
        ? `<div class="card"><b>⭐ Responsável no Terreno:</b> ${orderedTeam
            .filter(isLeader)
            .map(
              (l) =>
                `${esc(l.worker.name)} (${esc(l.role || l.worker.role || 'Chefe')})${
                  l.worker.phone ? ` · <a href="tel:${esc(l.worker.phone)}">${esc(l.worker.phone)}</a>` : ''
                }`,
            )
            .join(' | ')}</div>`
        : ''
    }
    <h2>Equipa no terreno (${team.length})</h2>
    <table>
      <thead><tr><th>Nome</th><th>Função</th><th>Empresa</th><th>Telefone</th></tr></thead>
      <tbody>
        ${
          orderedTeam.length
            ? orderedTeam
                .map((t) => {
                  const w = t.worker;
                  return `<tr><td><b>${esc(w.name || 'Trabalhador')}</b></td>
                    <td>${esc(t.role || w.role || 'Montador')}</td><td>${esc(w.company || '—')}</td>
                    <td>${w.phone ? `<a href="tel:${esc(w.phone)}">${esc(w.phone)}</a>` : '—'}</td></tr>`;
                })
                .join('')
            : '<tr><td colspan="4">Sem equipa atribuída.</td></tr>'
        }
      </tbody>
    </table>
    <h2>Contactos úteis (${contacts.length})</h2>
    <table>
      <thead><tr><th>Nome / Entidade</th><th>Função</th><th>Telefone</th><th>Email</th></tr></thead>
      <tbody>
        ${
          contacts.length
            ? contacts
                .map(
                  (c) => `<tr><td><b>${esc(c.name || '—')}</b></td>
          <td>${esc(c.role || '—')}</td><td>${
            c.phone
              ? `<a
          href="tel:${esc(c.phone)}">${esc(c.phone)}</a>`
              : '—'
          }</td><td>${esc(c.email || '—')}</td>
          </tr>`,
                )
                .join('')
            : '<tr><td colspan="4">Sem contactos adicionais.</td></tr>'
        }
      </tbody>
    </table>${
      orderedTeam.some((t) =>
        (d.files || []).some(
          (a) =>
            String(a.worker_id || '') === String(t.workerId) ||
            (a.entity_type === 'worker' && String(a.entity_id || '') === String(t.workerId)),
        ),
      )
        ? `<h2>Documentos por Trabalhador</h2>
    <table><thead><tr><th>Trabalhador</th><th>Ficheiros Anexados</th></tr></thead><tbody>
    ${orderedTeam
      .map((t) => {
        const docs = (d.files || []).filter(
          (a) =>
            String(a.worker_id || '') === String(t.workerId) ||
            (a.entity_type === 'worker' && String(a.entity_id || '') === String(t.workerId)),
        );
        if (!docs.length) return '';
        return `<tr><td><b>${esc(t.worker.name || 'Trabalhador')}</b></td><td>${docs
          .map((a) => esc(a.file_name))
          .join(' · ')}</td></tr>`;
      })
      .join('')}</tbody></table>`
        : ''
    }`,
    travel: `
    <h2>Viagens (${travels.length})</h2>
    <table>
      <thead><tr><th>Tipo</th><th>Data / Hora</th><th>Companhia</th><th>N.º Voo</th><th>Origem → Destino</th><th>Passageiros</th></tr></thead>
      <tbody>
        ${
          travels.length
            ? travels
                .map((tr) => {
                  const mainT = [tr.time, tr.arrivalTime].filter(Boolean).join('-');
                  const stop = tr.stopover ? ` (via ${tr.stopover})` : '';
                  return `<tr><td><b>${esc(tr.type || 'Viagem')}</b></td>
          <td>${fmtDate(tr.date)}${mainT ? ` · ${esc(mainT)}` : ''}</td><td>${esc(tr.company || '—')}</td>
          <td><b>${esc(String(tr.flightNumber || tr.flight || '').replace(/^voo\s*/i, '') || '—')}</b></td>
          <td><b>${esc(tr.origin || tr.from || '—')} → ${esc(stop)}${esc(tr.destination || tr.to || '—')}</b></td>
          <td>${names(tr.workerIds || [tr.workerId])}</td>
          </tr>`;
                })
                .join('')
            : '<tr><td colspan="6">Sem viagens registadas.</td></tr>'
        }
      </tbody>
    </table>
    <h2>Hotel (${stays.length})</h2>
    <table>
      <thead><tr><th>Hotel</th><th>Quarto</th><th>Hóspedes</th><th>Check-in</th><th>Check-out</th></tr></thead>
      <tbody>
        ${
          rooms.length
            ? rooms
                .map(
                  ({ s, r, first, span }) => `<tr>${
                    first
                      ? `<td rowspan="${span}">
          <b>${esc(s.hotel || 'Hotel')}</b>${
            s.address
              ? `<br>
          <small>${esc(s.address)}</small>`
              : ''
          }${
            s.bookingRef
              ? `<br>
          <small>Reserva ${esc(s.bookingRef)}</small>`
              : ''
          }</td>`
                      : ''
                  }<td>${esc([r.label, r.type].filter((x) => x && x !== '—').join(' · ') || '—')}</td>
          <td>${names(r.workerIds)}</td>${
            first
              ? `<td rowspan="${span}">${fmtDate(s.checkin)}</td><td
          rowspan="${span}">${fmtDate(s.checkout)}</td>`
              : ''
          }</tr>`,
                )
                .join('')
            : '<tr><td colspan="5">Sem alojamento registado.</td></tr>'
        }
      </tbody>
    </table>${
      cars.length
        ? `<h2>Rent-a-car (${cars.length})</h2>
    <table><thead><tr><th>Empresa / Viatura</th><th>Levantamento</th><th>Entrega</th><th>Ref.</th></tr></thead><tbody>
    ${cars
      .map(
        (c) =>
          `<tr><td><b>${esc(c.rentalCompany || 'Rent-a-car')}</b>${c.vanType ? `<br><small>${esc(c.vanType)}</small>` : ''}</td>` +
          `<td>${fmtDate(c.pickupDate)}${c.pickupTime ? ` · ${esc(c.pickupTime)}` : ''}${c.pickupLocation ? `<br><small>${esc(c.pickupLocation)}</small>` : ''}</td>` +
          `<td>${fmtDate(c.returnDate)}${c.returnTime ? ` · ${esc(c.returnTime)}` : ''}${c.returnLocation ? `<br><small>${esc(c.returnLocation)}</small>` : ''}</td>` +
          `<td>${esc(c.rentalRef || '—')}</td></tr>`,
      )
      .join('')}</tbody></table>`
        : ''
    }`,
    trucks: `
    <h2>Camiões e viaturas (${trucks.length})</h2>
    <table>
      <thead><tr><th>Transportadora</th><th>Matrícula</th><th>Motorista</th><th>Data / Hora</th><th>Passe / Slot</th></tr></thead>
      <tbody>
        ${
          trucks.length
            ? trucks
                .map(
                  (t) => `<tr><td><b>${esc(t.company || 'Viatura')}</b></td><td>
          <code>${esc(t.plate || '—')}</code></td><td>${esc(t.driver || '—')}</td>
          <td>${fmtDate(t.date)}${t.time ? ` · ${esc(t.time)}` : ''}</td>
          <td>${esc(t.passStatus || '—')}${t.passSlot ? ` (${esc(t.passSlot)})` : ''}</td>
          </tr>`,
                )
                .join('')
            : '<tr><td colspan="5">Sem viaturas registadas.</td></tr>'
        }
      </tbody>
    </table>${
      accessDocs.length
        ? `<h2>Guias &amp; Documentação de Acesso (${accessDocs.length})</h2>
    <table><thead><tr><th>Tipo</th><th>Ref.</th><th>Matrícula</th><th>Condutor</th><th>Notas</th></tr></thead><tbody>
    ${accessDocs
      .map(
        (td) =>
          `<tr><td>${esc(td.docType || 'Doc')}</td><td><b>${esc(td.ref || '—')}</b></td>` +
          `<td>${esc(td.plate || '—')}</td><td>${esc(td.driver || '—')}</td><td>${esc(td.notes || '—')}</td></tr>`,
      )
      .join('')}</tbody></table>`
        : ''
    }`,
  };
}

export function buildOfflineBriefcaseHtml(
  d = {},
  { esc = (v) => String(v ?? ''), fmtDate = (v) => v || '—' } = {},
) {
  const f = d.fair || {};
  const sec = briefcaseSectionsHtml(d, { esc, fmtDate }),
    c = sec.counts;
  return `<!doctype html>
<html lang="pt">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ficha de Feira — ${esc(f.name || 'Feira')}</title>
<style>
  *{box-sizing:border-box}
  body{font:13px "Segoe UI",Arial,sans-serif;color:#0f172a;background:#f1f5f9;margin:0;padding:16px}
  .shell{max-width:1080px;margin:0 auto;background:#fff;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,.08);overflow:hidden}
  .top{background:#0f172a;color:#fff;padding:20px 24px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px}
  .top h1{margin:0 0 4px;font-size:24px}
  .top .where{color:#cbd5e1}
  .top .actions{display:flex;flex-direction:column;align-items:flex-end;gap:6px}
  .top .note{font-size:11px;color:#94a3b8}
  .btn-print{background:#fff;color:#0f172a;border:none;padding:9px 16px;border-radius:8px;cursor:pointer;font-weight:700;font-size:13px}
  .tabs{display:flex;gap:6px;background:#1e293b;padding:10px 24px;flex-wrap:wrap}
  .tab-btn{background:#334155;color:#cbd5e1;border:none;padding:8px 14px;border-radius:6px;font-weight:600;font-size:12.5px;cursor:pointer}
  .tab-btn.active{background:#2563eb;color:#fff}
  .pane{display:none;padding:22px 24px}
  .pane.active{display:block}
  h2{font-size:14px;border-bottom:2px solid #e2e8f0;padding-bottom:6px;margin:6px 0 12px;text-transform:uppercase;letter-spacing:.03em;color:#1e293b}
  h2+table,h2+.grid{margin-top:0}
  table{width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:20px}
  th,td{border:1px solid #cbd5e1;padding:9px 10px;text-align:center;vertical-align:middle}
  th{background:#f1f5f9;font-size:11px;text-transform:uppercase;color:#475569}
  td code{font-size:12px}
  a{color:#1d4ed8;text-decoration:none}
  .grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:20px}
  .card{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px}
  .card ul{list-style:none;margin:8px 0 0;padding:0}
  .card li{display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-top:1px dashed #e2e8f0}
  .card li:first-child{border-top:0}
  .card em{font-style:normal;color:#475569;white-space:nowrap}
  .instr-box{background:#eff6ff;border:1px solid #bfdbfe;border-left:4px solid #2563eb;border-radius:8px;padding:12px 14px;margin-bottom:18px;text-align:left}
  .instr-box p{margin:0;color:#1e293b;line-height:1.5;font-size:13px}
  .muted{color:#94a3b8;margin:8px 0 0}
  @media (max-width:760px){.grid{grid-template-columns:1fr 1fr}}
  @media print{
    body{background:#fff;padding:0}.shell{box-shadow:none;border-radius:0;max-width:none}
    .tabs,.top .actions{display:none!important}
    .top{background:#fff;color:#0f172a;border-bottom:2px solid #0f172a;padding:0 0 10px}.top .where{color:#334155}
    .pane{display:block!important;padding:14px 0 0;break-inside:auto}
    .pane+.pane{break-before:page}
    tr,.card{break-inside:avoid}thead{display:table-header-group}
    table{font-size:10.5px;margin-bottom:12px}th,td{padding:5px 6px;word-break:break-word}
    .grid{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:8px}.card{padding:8px}
    .top{display:block}h2{break-after:avoid}a{color:#0f172a}
    th,td,.card{-webkit-print-color-adjust:exact;print-color-adjust:exact}
    @page{size:A4;margin:12mm}
  }
</style>
</head>
<body>
<div class="shell">
  <div class="top">
    <div>
      <h1>${esc(f.name || 'Feira')}</h1>
      <div class="where">${esc([f.venue, f.city, f.country].filter(Boolean).join(' · ') || '—')}${f.address ? ` · ${esc(f.address)}` : ''}</div>
    </div>
    <div class="actions">
      <button class="btn-print" onclick="window.print()">🖨️ Imprimir / Guardar PDF</button>
      <span class="note">Este ficheiro abre sem internet.</span>
    </div>
  </div>
  <div class="tabs">
    <button class="tab-btn active" onclick="showTab('tab1',this)">📐 Stands & Datas (${c.projects})</button>
    <button class="tab-btn" onclick="showTab('tab2',this)">👷 Equipa & Contactos (${c.team})</button>
    <button class="tab-btn" onclick="showTab('tab3',this)">✈️ Viagens &amp; Hotel (${c.travel})</button>
    <button class="tab-btn" onclick="showTab('tab4',this)">🚛 Camiões &amp; Acessos (${c.trucks})</button>
  </div>

  <div id="tab1" class="pane active">
    ${sec.stands}
  </div>

  <div id="tab2" class="pane">
    ${sec.team}
  </div>

  <div id="tab3" class="pane">
    ${sec.travel}
  </div>

  <div id="tab4" class="pane">
    ${sec.trucks}
  </div>
</div>
<script>
function showTab(id,btn){
  document.querySelectorAll('.pane').forEach(p=>p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  btn.classList.add('active');
}
</script>
</body>
</html>`;
}

export function formatBriefcaseWhatsAppText(d = {}, fmtDate = (v) => v || '—') {
  const f = d.fair || {};
  const wm = new Map((d.workers || []).map((w) => [String(w.id), w]));
  const projects = d.project || [];
  const team = (d.fair_team || []).map((t) => ({ ...t, worker: wm.get(String(t.workerId)) || {} }));
  const stays = d.accommodation || [];
  const trucks = d.truck || [];
  const lines = [];
  lines.push(`📋 *FICHA DE FEIRA — ${f.name || 'Feira'}*`);
  lines.push(`📍 *Local:* ${[f.venue, f.city, f.country].filter(Boolean).join(' · ') || '—'}`);
  if (f.address) lines.push(`🗺️ *Morada:* ${f.address}`);
  lines.push(
    `📅 *Montagem:* ${fmtDate(f.buildStart)} → ${fmtDate(f.buildEnd)} | *Feira:* ${fmtDate(f.eventStart)} ` +
      `→ ${fmtDate(f.eventEnd)} | *Desmontagem:* ${fmtDate(f.dismantleStart)} → ${fmtDate(f.dismantleEnd)}`,
  );
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  if (projects.length) {
    lines.push(`📐 *1. STANDS / PROJETOS (${projects.length}):*`);
    projects.forEach((p) => {
      const place = [
        p.hall && !/^(pav|hall)/i.test(p.hall) ? `Pav. ${p.hall}` : p.hall,
        p.stand && !/^stand/i.test(p.stand) ? `Stand ${p.stand}` : p.stand,
      ]
        .filter(Boolean)
        .join(' · ');
      lines.push(
        `  • *${p.projectName || p.name || 'Stand'}* (${p.client || 'Cliente'})${place ? ` — ${place}` : ''}`,
      );
    });
  }

  if (team.length) {
    lines.push(`\n👷 *2. EQUIPA & CREDENCIAIS (${team.length}):*`);
    team.forEach((t) => {
      const w = t.worker;
      lines.push(
        `  • *${w.name || 'Trabalhador'}* (${t.role || w.role || 'Montador'}) — Passes: Montagem ` +
          `[${t.badgeStatus || 'Por pedir'}]${
            t.exhibitorBadgeStatus && t.exhibitorBadgeStatus !== 'Não aplicável'
              ? ` / Expositor ` + `[${t.exhibitorBadgeStatus}]`
              : ''
          }${w.phone ? ` · Tel: ${w.phone}` : ''}`,
      );
    });
  }

  const travels = d.travel || [];
  if (travels.length) {
    lines.push(`\n✈️ *VIAGENS (${travels.length}):*`);
    travels.forEach((tr) => {
      const flight = String(tr.flightNumber || tr.flight || '').replace(/^voo\s*/i, '');
      const route = tr.origin || tr.destination ? ` · ${tr.origin || '?'} → ${tr.destination || '?'}` : '';
      lines.push(
        `  • *${tr.type || 'Viagem'}* ${fmtDate(tr.date)}${tr.time ? ` ${tr.time}` : ''} — ${tr.company || ''}${flight ? ` ${flight}` : ''}${route}`,
      );
    });
  }

  if (stays.length) {
    lines.push(`\n🏨 *3. ALOJAMENTO (${stays.length}):*`);
    stays.forEach((s) => {
      lines.push(
        `  • *${s.hotel || 'Hotel'}* (${fmtDate(s.checkin)} → ${fmtDate(s.checkout)})${s.address ? ` · ${s.address}` : ''}`,
      );
    });
  }

  if (trucks.length) {
    lines.push(`\n🚛 *4. CAMIÕES (${trucks.length}):*`);
    trucks.forEach((t) => {
      lines.push(
        `  • *${t.company || 'Camião'}* [${t.plate || 'Sem matr.'}] — ${fmtDate(t.date)} ${t.time || ''} (${t.driver || 'Motorista'})`,
      );
    });
  }

  if (f.missionInstructions) {
    lines.push(`\n📝 *INSTRUÇÕES:*\n${f.missionInstructions}`);
  }
  return lines.join('\n');
}

export async function exportOfflineBriefcase(fid, fairDataFn, ctx, overrideData = null) {
  const { esc, fmtDate, downloadText, toast } = ctx;
  const d = overrideData || (await fairDataFn(fid));
  const html = buildOfflineBriefcaseHtml(d, { esc, fmtDate });
  const safeSlug =
    String(d.fair?.name || 'feira')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'feira';
  const fileName = `ficha-feira-${safeSlug}-${new Date().toISOString().slice(0, 10)}.html`;
  if (downloadText) {
    downloadText(fileName, html, 'text/html;charset=utf-8');
  }
  toast(`📋 Ficha de Feira offline exportada (${fileName})!`);
  return { fileName, bytes: html.length };
}

export async function openOfflineBriefcaseModal(fid, fairDataFn, ctx) {
  const { $, $$, api, esc, fmtDate, modal, toast, openFairDetail } = ctx;
  let d = await fairDataFn(fid);
  let activePane = 'p1';
  let draftInstructions = String(d.fair?.missionInstructions || '');

  const effectiveData = () => ({
    ...d,
    fair: { ...(d.fair || {}), missionInstructions: draftInstructions.trim() },
  });

  const clearDirty = () => {
    const box = $('#modalContainer');
    if (box) delete box.dataset.dirty;
  };

  const syncDraftInstructions = async () => {
    const trimmed = draftInstructions.trim();
    const saved = String(d.fair?.missionInstructions || '').trim();
    if (trimmed === saved) {
      clearDirty();
      return;
    }
    const f = d.fair || {};
    await api('/records/fair/' + encodeURIComponent(fid), {
      method: 'PATCH',
      json: { ...f, missionInstructions: trimmed },
    });
    d.fair = { ...f, missionInstructions: trimmed };
    clearDirty();
    if (openFairDetail) openFairDetail(fid);
  };

  modal(`
    <div class="modal-head ux-modal-head-dark">
      <div>
        <h3 class="ux-modal-title-dark">📋 Ficha de Feira — ${esc(d.fair?.name || 'Feira')}</h3>
        <small class="ux-modal-sub-dark">Stands, equipa, viagens, camiões, instruções à mão e documentos por trabalhador (PDF, WhatsApp ou Offline).</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>
    <div id="mbModalRoot"></div>
  `);

  const renderModal = () => {
    const cur = effectiveData();
    const sec = briefcaseSectionsHtml(cur, { esc, fmtDate });
    const bodyHtml =
      activePane === 'p5'
        ? missionInstructionsAndDocsTabHtml(cur, { esc })
        : sec[{ p1: 'stands', p2: 'team', p3: 'travel', p4: 'trucks' }[activePane] || 'stands'];
    const root = $('#mbModalRoot');
    if (!root) return;
    root.innerHTML = `
      <div class="ux-row-between fob-toolbar">
        <div class="ux-btn-row-wrap">
          ${[
            ['p1', '📐 Stands & Datas', sec.counts.projects],
            ['p2', '👷 Equipa & Contactos', sec.counts.team],
            ['p3', '✈️ Viagens, Hotel & Carros', sec.counts.travel],
            ['p4', '🚛 Camiões & Acessos', sec.counts.trucks],
            ['p5', '📝 Instruções & Docs', sec.counts.docs],
          ]
            .map(
              ([id, label, n]) =>
                `<button type="button" class="btn ${activePane === id ? 'primary' : ''}" data-mb-tab="${id}">${label} (${n})</button>`,
            )
            .join('')}
        </div>
        <div class="fob-actions">
          <button type="button" class="btn primary" id="mbPdfBtn" title="Abre documento pronto a guardar em PDF para enviar no WhatsApp (abre direto em qualquer telemóvel)">📄 Guardar PDF</button>
          <button type="button" class="btn fob-wa-btn" id="mbWaBtn">📲 Texto WhatsApp</button>
          <button type="button" class="btn" id="mbHtmlBtn" title="Descarrega ficheiro .html offline para computador/telemóvel">💻 Ficheiro .html</button>
        </div>
      </div>

      <div class="mb-content" id="mbSheetHost">${bodyHtml}</div>
    `;

    $$('#mbModalRoot [data-mb-tab]').forEach((b) => {
      b.onclick = () => {
        activePane = b.dataset.mbTab;
        renderModal();
        clearDirty();
      };
    });

    if (activePane === 'p5') {
      bindInstructionsAndDocsTab($('#mbSheetHost'), {
        fid,
        d: cur,
        ctx,
        onDraftChange: (txt) => {
          draftInstructions = String(txt ?? '');
        },
        reloadModal: async () => {
          d = await fairDataFn(fid);
          draftInstructions = String(d.fair?.missionInstructions || '');
          renderModal();
          clearDirty();
        },
      });
    }

    $('#mbPdfBtn').onclick = () => {
      const snap = effectiveData();
      syncDraftInstructions().catch(() => {});
      const html = buildOfflineBriefcaseHtml(snap, { esc, fmtDate });
      const w = window.open('about:blank', '_blank');
      if (!w) return toast('Permite a abertura de janelas para gerar o PDF.');
      w.document.open();
      w.document.write(html);
      w.document.close();
      const pb = w.document.querySelector('.btn-print');
      if (pb) pb.onclick = () => w.print();
      const tabs = [...w.document.querySelectorAll('.tab-btn')];
      const panes = [...w.document.querySelectorAll('.pane')];
      tabs.forEach((tb, idx) => {
        tb.onclick = () => {
          panes.forEach((p, i) => p.classList.toggle('active', i === idx));
          tabs.forEach((b, i) => b.classList.toggle('active', i === idx));
        };
      });
      setTimeout(() => {
        try {
          w.print();
        } catch {}
      }, 350);
    };

    $('#mbWaBtn').onclick = () => {
      const snap = effectiveData();
      syncDraftInstructions().catch(() => {});
      const text = formatBriefcaseWhatsAppText(snap, fmtDate);
      window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(text), '_blank');
    };

    $('#mbHtmlBtn').onclick = () => {
      const snap = effectiveData();
      syncDraftInstructions().catch(() => {});
      exportOfflineBriefcase(fid, fairDataFn, ctx, snap);
    };
  };

  renderModal();
}
