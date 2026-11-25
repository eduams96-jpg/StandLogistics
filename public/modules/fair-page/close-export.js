import { __pl } from './pl.js';
export function createCloseExport(ctx, h) {
  const { $, records, esc, toast, api, go, modal, closeModal, downloadText, csvCell } = ctx;
  const fairData = (...args) => h.fairData(...args);
  const fairReadiness = (...args) => h.fairReadiness(...args);
  const openFairDetail = (...args) => h.openFairDetail(...args);
  async function closeFair(fid) {
    const d = await fairData(fid),
      fileCount = (d.files || []).length;
    const msg = fileCount
      ? `Encerrar esta Feira, arquivar snapshot e descarregar ZIP com ${__pl(fileCount, 'documento', 'documentos')}?`
      : 'Encerrar esta Feira e criar um snapshot no Arquivo?';
    if (!confirm(msg)) return;
    const r = fairReadiness(d),
      snapshot = {
        fair: d.fair,
        projects: d.project,
        team: d.fair_team,
        travel: d.travel,
        accommodation: d.accommodation,
        trucks: d.truck,
        requirements: d.requirement,
        tasks: d.task,
        budgets: d.budget,
        costs: d.cost,
        contacts: d.contact,
        occurrences: d.occurrence,
        rfqs: d.rfq,
        invoices: d.invoice,
        transportDocs: d.fair_transport_doc,
        files: d.files,
        closedAt: new Date().toISOString(),
      },
      finalSummary = {
        projects: d.project.length,
        workers: r.teamIds.length,
        budget: r.budget,
        committed: r.committed,
        spent: d.cost
          .filter((x) => x.costStage !== 'Adjudicado')
          .reduce((n, x) => n + Number(x.amount || 0), 0),
        openPoints: r.openTasks,
        travelPending: r.pendingTravel,
      };
    await api('/records/fair_archive', {
      method: 'POST',
      json: { fairId: fid, closedAt: new Date().toISOString(), snapshot, finalSummary },
    });
    await api('/records/fair/' + encodeURIComponent(fid), {
      method: 'PATCH',
      json: { ...d.fair, state: 'Concluída', isClosed: true, closedAt: new Date().toISOString() },
    });
    if (fileCount > 0) {
      try {
        const slug = String(d.fair?.name || 'feira')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        const b = await api('/attachments/bundle-ticket', {
          method: 'POST',
          json: { fairId: fid, name: `documentos-${slug || 'feira'}` },
        });
        if (b?.ticket) {
          const a = document.createElement('a');
          a.href = `/api/attachments/bundle-download?ticket=${encodeURIComponent(b.ticket)}`;
          a.download = '';
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
      } catch {}
    }
    toast(
      fileCount ? 'Feira encerrada, arquivada e documentos guardados em ZIP' : 'Feira encerrada e arquivada',
    );
    go('archive');
  }
  async function reopenFair(fid) {
    const f = (await api('/records/fair/' + encodeURIComponent(fid))).item;
    await api('/records/fair/' + encodeURIComponent(fid), {
      method: 'PATCH',
      json: { ...f, state: 'Em preparação', isClosed: false, reopenedAt: new Date().toISOString() },
    });
    toast('Feira reaberta');
    openFairDetail(fid);
  }
  function xlsCell(v) {
    return esc(String(v ?? ''));
  }
  function downloadXls(name, headers, rows) {
    const html = `<html><head><meta charset="utf-8"></head><body><table border="1"><thead><tr>${headers.map((h) => `<th>${xlsCell(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${xlsCell(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`;
    downloadText(name, html, 'application/vnd.ms-excel;charset=utf-8');
  }
  async function exportOperationalData() {
    modal(
      `<div class="modal-head"><h3>Exportar dados</h3><button class="btn" data-close>Fechar</button></div><form id="exportForm" class="form">
        <label>Dados<select id="exportType"><option value="fair">Feiras</option><option value="project">Projetos</option><option value="worker">Trabalhadores</option><option value="supplier">` +
        `Fornecedores</option><option value="travel">Viagens</option><option value="cost">Custos</option><option value="invoice">Faturas</option></select></label><label>Formato<select ` +
        `id="exportFormat"><option value="csv">CSV</option><option value="xls">Excel (.xls)</option></select></label>
        <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Exportar</button></div></form>`,
    );
    $('#exportForm').onsubmit = async (e) => {
      e.preventDefault();
      const type = $('#exportType').value,
        items = await records(type, { archived: 'all' }),
        defs = {
          fair: [
            ['ID', 'Nome', 'Cidade', 'País', 'Recinto', 'Estado', 'Início Feira', 'Fim Feira'],
            (x) => [x.id, x.name, x.city, x.country, x.venue, x.state, x.eventStart, x.eventEnd],
          ],
          project: [
            ['ID', 'Feira ID', 'Projeto', 'Cliente', 'Hall', 'Stand'],
            (x) => [x.id, x.fairId, x.projectName || x.name, x.client, x.hall, x.stand],
          ],
          worker: [
            [
              'ID',
              'Nome',
              'Função',
              'Vínculo',
              'Empresa',
              'Telefone',
              'Email',
              'CC',
              'Validade CC',
              'Passaporte',
              'Validade Passaporte',
            ],
            (x) => [
              x.id,
              x.name,
              x.role,
              x.workerType,
              x.company,
              x.phone,
              x.email,
              x.ccNumber,
              x.ccExpiry,
              x.passportNumber,
              x.passportExpiry,
            ],
          ],
          supplier: [
            ['ID', 'Nome', 'Categorias', 'NIF', 'Contacto', 'Telefone', 'Email'],
            (x) => [x.id, x.name, (x.categories || []).join(', '), x.vat, x.contact, x.phone, x.email],
          ],
          travel: [
            ['ID', 'Feira ID', 'Tipo', 'Data', 'Hora', 'Empresa', 'Passageiros'],
            (x) => [
              x.id,
              x.fairId,
              x.type,
              x.date,
              x.time,
              x.company,
              (x.workerIds || [x.workerId]).filter(Boolean).join(','),
            ],
          ],
          cost: [
            ['ID', 'Feira ID', 'Projeto ID', 'Fase', 'Categoria', 'Descrição', 'Fornecedor', 'Valor'],
            (x) => [x.id, x.fairId, x.projectId, x.costStage, x.category, x.description, x.vendor, x.amount],
          ],
          invoice: [
            ['ID', 'Feira ID', 'Custo ID', 'Número', 'Data', 'Vencimento', 'Estado', 'Valor'],
            (x) => [x.id, x.fairId, x.costId, x.number, x.date, x.dueDate, x.state, x.amount],
          ],
        },
        [headers, rowFn] = defs[type],
        rows = items.map(rowFn),
        base = `stand-logistics-${type}-${new Date().toISOString().slice(0, 10)}`;
      if ($('#exportFormat').value === 'xls') downloadXls(base + '.xls', headers, rows);
      else
        downloadText(
          base + '.csv',
          '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(';')).join('\n'),
          'text/csv;charset=utf-8',
        );
      closeModal();
      toast(`${__pl(items.length, 'registo exportado', 'registos exportados')}`);
    };
  }
  return { closeFair, reopenFair, exportOperationalData };
}
