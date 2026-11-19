export function createArchivePage(ctx) {
  const {
    $,
    $$,
    records,
    fairActive,
    euro,
    fmtDate,
    esc,
    paintOnInput,
    reopenFair,
    api,
    toast,
    modal,
    downloadText,
    csvCell,
    closeModal,
    openFairDetail,
  } = ctx;
  async function renderArchive() {
    const [archives, fairs] = await Promise.all([
        records('fair_archive', { archived: 'all' }),
        records('fair', { archived: 'all' }),
      ]),
      fm = new Map(fairs.map((x) => [String(x.id), x]));
    const rows = archives.sort((a, b) => String(b.closedAt || '').localeCompare(String(a.closedAt || '')));
    $('#view').innerHTML = `<div class="page-head"><div><h3>Arquivo de Feiras</h3>
        <p>Snapshots imutáveis da operação no momento do encerramento.</p></div></div><div class="kpis kpis4">
        <div class="kpi"><span>Snapshots</span><b>${rows.length}</b></div><div class="kpi">
        <span>Feiras concluídas</span><b>${fairs.filter((x) => !fairActive(x)).length}</b></div><div
        class="kpi">
        <span>Projetos arquivados</span><b>${rows.reduce((n, x) => n + Number(x.finalSummary?.projects || x.snapshot?.projects?.length || 0), 0)}</b>
        </div><div class="kpi">
        <span>Valor comprometido</span><b>${euro(rows.reduce((n, x) => n + Number(x.finalSummary?.committed || 0), 0))}</b>
        </div></div><div class="toolbar"><input id="archiveQ" placeholder="Pesquisar Feira..."></div><div
        class="archive-grid" id="archiveGrid"></div>`;
    const paint = () => {
      const q = $('#archiveQ').value.toLowerCase(),
        xs = rows.filter((a) => {
          const f = fm.get(String(a.fairId)) || a.snapshot?.fair || {};
          return `${f.name || ''} ${f.city || ''}`.toLowerCase().includes(q);
        });
      $('#archiveGrid').innerHTML =
        xs
          .map((a) => {
            const f = fm.get(String(a.fairId)) || a.snapshot?.fair || {},
              s = a.finalSummary || {};
            return `<article class="archive-card"><div><span>Encerrada ${fmtDate(a.closedAt)}</span>
              <h4>${esc(f.name || 'Feira')}</h4>
              <small>${esc([f.city, f.country].filter(Boolean).join(' · '))}</small></div><div
              class="archive-metrics">
              <span><b>${s.projects ?? a.snapshot?.projects?.length ?? 0}</b> projetos</span><span><b>${s.workers ?? 0}</b> pessoas</span><span><b>${euro(s.spent || 0)}</b> gasto</span>
              </div><div class="actions"><button class="btn primary"
              data-archive-open="${esc(a.id)}">Consultar</button><button class="btn"
              data-archive-compare="${esc(a.fairId)}">Comparar edições</button>${
                fairActive(f)
                  ? ''
                  : `<button
              class="btn" data-archive-reopen="${esc(a.fairId)}">Reabrir</button>`
              }</div></article>`;
          })
          .join('') || '<div class="empty">Ainda não existem snapshots.</div>';
      $$('[data-archive-open]').forEach((b) => (b.onclick = () => openArchive(b.dataset.archiveOpen)));
      $$('[data-archive-compare]').forEach(
        (b) => (b.onclick = () => openEditionComparison(b.dataset.archiveCompare)),
      );
      $$('[data-archive-reopen]').forEach((b) => (b.onclick = () => reopenFair(b.dataset.archiveReopen)));
    };
    paintOnInput($('#archiveQ'), paint);
    paint();
  }
  async function openEditionComparison(fairId) {
    const r = await api('/editions/compare?fairId=' + encodeURIComponent(fairId)),
      xs = r.editions || [];
    if (xs.length < 2) return toast('Ainda só existe uma edição ligada a esta Feira.');
    const base = xs[0];
    modal(
      `<div class="modal-head"><div><h3>Comparação entre edições</h3>
        <small>${xs.length} edições ligadas · valores históricos e operacionais</small></div><button
        class="btn" data-close>Fechar</button></div><div class="edition-compare-wrap"><table
        class="edition-compare"><thead><tr><th>Edição</th><th>Projetos</th><th>Equipa</th><th>Orçamento</th>
        <th>Gasto</th><th>Faturado</th><th>Pago</th><th>Ocorrências</th></tr></thead>
        <tbody>${xs
          .map(
            (x, i) => `<tr class="${String(x.fairId) === String(fairId) ? 'selected' : ''}"><td>
        <b>${esc(x.name)}</b><small>${fmtDate(x.date)} · ${esc(x.state || '')}</small></td>
        <td>${x.projects}${i ? `<small>${x.delta.projects >= 0 ? '+' : ''}${x.delta.projects}</small>` : ''}</td>
        <td>${x.workers}${i ? `<small>${x.delta.workers >= 0 ? '+' : ''}${x.delta.workers}</small>` : ''}</td>
        <td>${euro(x.budget)}${i ? `<small>${x.delta.budget >= 0 ? '+' : ''}${euro(x.delta.budget)}</small>` : ''}</td>
        <td>${euro(x.spent)}${i ? `<small>${x.delta.spent >= 0 ? '+' : ''}${euro(x.delta.spent)}</small>` : ''}</td>
        <td>${euro(x.invoiced)}</td><td>${euro(x.paid)}</td>
        <td>${x.occurrences}${i ? `<small>${x.delta.occurrences >= 0 ? '+' : ''}${x.delta.occurrences}</small>` : ''}</td>
        </tr>`,
          )
          .join('')}</tbody></table></div><div class="modal-actions"><button class="btn"
        id="editionCompareCsv">Exportar CSV</button><button class="btn" data-close>Fechar</button></div>`,
    );
    $('#editionCompareCsv').onclick = () => {
      const rows = [
        ['Edição', 'Data', 'Projetos', 'Equipa', 'Orçamento', 'Gasto', 'Faturado', 'Pago', 'Ocorrências'],
        ...xs.map((x) => [
          x.name,
          x.date,
          x.projects,
          x.workers,
          x.budget,
          x.spent,
          x.invoiced,
          x.paid,
          x.occurrences,
        ]),
      ];
      downloadText(
        'comparacao-edicoes.csv',
        '\ufeff' + rows.map((row) => row.map(csvCell).join(';')).join('\r\n'),
        'text/csv;charset=utf-8',
      );
    };
  }
  async function openArchive(id) {
    const a = (await api('/records/fair_archive/' + encodeURIComponent(id))).item,
      s = a.snapshot || {},
      f = s.fair || {},
      sum = a.finalSummary || {},
      files = s.files || [];
    modal(
      `<div class="modal-head"><div><span class="archive-mode">MODO LEITURA</span>
        <h3>${esc(f.name || 'Feira arquivada')}</h3><small>Snapshot de ${fmtDate(a.closedAt)}</small></div>
        <button class="btn" data-close>Fechar</button></div><div class="kpis kpis4"><div class="kpi">
        <span>Projetos</span><b>${sum.projects ?? s.projects?.length ?? 0}</b></div><div class="kpi">
        <span>Equipa</span><b>${sum.workers ?? 0}</b></div><div class="kpi">
        <span>Gasto</span><b>${euro(sum.spent || 0)}</b></div><div class="kpi">
        <span>Pontos abertos no fecho</span><b>${sum.openPoints ?? 0}</b></div></div><div class="grid2">
        <section class="card"><h4>Dados finais</h4><div class="detail-list"><div>
        <span>Local</span><b>${esc([f.city, f.country, f.venue].filter(Boolean).join(' · ') || '—')}</b></div>
        <div>
        <span>Datas</span><b>${fmtDate(f.eventStart || f.buildStart)} → ${fmtDate(f.eventEnd || f.dismantleEnd)}</b>
        </div><div><span>Orçamento</span><b>${euro(sum.budget || 0)}</b></div><div>
        <span>Comprometido</span><b>${euro(sum.committed || 0)}</b></div></div></section><section
        class="card"><h4>Conteúdo do snapshot</h4>${[
          ['Projetos', s.projects],
          ['Viagens', s.travel],
          ['Alojamentos', s.accommodation],
          ['Camiões', s.trucks],
          ['Requisitos', s.requirements],
          ['Tarefas', s.tasks],
          ['Ocorrências', s.occurrences],
          ['Ficheiros', files],
        ]
          .map(
            ([n, x]) =>
              `<div class="mini-row"><b>${n}</b><span>${Array.isArray(x) ? x.length : 0}</span></div>`,
          )
          .join('')}</section></div><div class="modal-actions"><button class="btn"
          id="archiveEdition">Criar nova edição</button><button class="btn"
          id="archiveJson">Exportar snapshot JSON</button><button class="btn" data-close>Fechar</button>
          </div>`,
    );
    $('#archiveJson').onclick = () =>
      downloadText(
        `arquivo-${String(f.name || 'feira').replace(/\W+/g, '-')}.json`,
        JSON.stringify(a, null, 2),
        'application/json',
      );
    $('#archiveEdition').onclick = () => {
      closeModal();
      newFairEdition(a);
    };
  }
  async function newFairEdition(archive) {
    const s = archive.snapshot || {},
      old = s.fair || {},
      suggest = (old.name || 'Feira').replace(/\b20\d{2}\b/g, String(new Date().getFullYear() + 1));
    modal(
      `<div class="modal-head"><h3>Nova edição</h3><button class="btn" data-close>Fechar</button></div><form
        id="editionForm" class="form"><label class="full">Nome<input id="editionName" value="${esc(suggest)}"
        required></label><label>Início Feira<input id="editionStart" type="date"
        required></label><label>Fim Feira<input id="editionEnd" type="date" required></label><label
        class="full"><span>Estruturas a copiar</span><div class="copy-options"><label><input type="checkbox"
        id="copyProjects" checked> Projetos/Stands</label><label><input type="checkbox" id="copyRequirements"
        checked> Requisitos</label><label><input type="checkbox" id="copyBudgets"
        checked> Estrutura de orçamento</label><label><input type="checkbox" id="copyContacts"
        checked> Contactos</label><label><input type="checkbox"
        id="copyTeam"> Equipa (reconfirmar pessoas)</label></div></label><div
        class="migration-info full">Não são copiados gastos reais, faturas, ocorrências ou viagens passadas.</div>
        <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button
        class="btn primary">Criar edição</button></div></form>`,
    );
    $('#editionForm').onsubmit = async (e) => {
      e.preventDefault();
      const fairRes = await api('/records/fair', {
          method: 'POST',
          json: {
            name: $('#editionName').value.trim(),
            city: old.city || '',
            country: old.country || '',
            venue: old.venue || '',
            state: 'Em Orçamentação',
            eventStart: $('#editionStart').value,
            eventEnd: $('#editionEnd').value,
            isClosed: false,
            copiedFromFairId: archive.fairId,
            editionRootFairId: old.editionRootFairId || old.copiedFromFairId || archive.fairId,
          },
        }),
        fid = fairRes.item.id;
      if ($('#copyProjects').checked)
        for (const x of s.projects || [])
          await api('/records/project', { method: 'POST', json: { ...x, id: undefined, fairId: fid } });
      if ($('#copyRequirements').checked)
        for (const x of s.requirements || [])
          await api('/records/requirement', {
            method: 'POST',
            json: { ...x, id: undefined, fairId: fid, state: 'Por tratar', completedAt: '' },
          });
      if ($('#copyBudgets').checked)
        for (const x of s.budgets || [])
          await api('/records/budget', { method: 'POST', json: { ...x, id: undefined, fairId: fid } });
      if ($('#copyContacts').checked)
        for (const x of s.contacts || [])
          await api('/records/contact', { method: 'POST', json: { ...x, id: undefined, fairId: fid } });
      if ($('#copyTeam').checked)
        for (const x of s.team || [])
          await api('/records/fair_team', { method: 'POST', json: { ...x, id: undefined, fairId: fid } });
      closeModal();
      toast('Nova edição criada');
      openFairDetail(fid);
    };
  }
  return { renderArchive, openEditionComparison, openArchive, newFairEdition };
}
