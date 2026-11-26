import { guardFormSave } from './form-save.js';
import { uiPerfSnapshot } from './ui-performance.js';
import { loadVenueCatalog, renderVenueCatalogCardHtml, bindVenueCatalogCard } from './venue-catalog.js';
import { __pl } from './fair-page/pl.js';
// Separadores das Definições: cada cartão vai para um grupo pelo título; a escolha fica guardada.
const SETTINGS_GROUPS = [
  ['geral', 'Geral', /janelas|password|aplicação desktop|acesso local/i],
  ['backups', 'Backups', /backup/i],
  ['email', 'Email', /email|smtp/i],
  ['users', 'Utilizadores', /utilizador/i],
  ['catalogo', 'Catálogo', /catálogo|recinto/i],
  ['sistema', 'Sistema', /.*/],
];
export function applySettingsTabs(root) {
  const grid = root?.querySelector('.settings-grid');
  if (!grid) return;
  let active = 'geral';
  try {
    active = localStorage.getItem('slSettingsTab') || 'geral';
  } catch {}
  const classify = () =>
    [...grid.children].forEach((card) => {
      const title = card.querySelector('h4')?.textContent || '';
      card.dataset.settingsGroup = SETTINGS_GROUPS.find(([, , re]) => re.test(title))[0];
    });
  const show = (key) => {
    active = key;
    classify();
    [...grid.children].forEach(
      (card) => (card.hidden = key !== 'tudo' && card.dataset.settingsGroup !== key),
    );
    root
      .querySelectorAll('[data-settings-tab]')
      .forEach((b) => b.classList.toggle('active', b.dataset.settingsTab === key));
    try {
      localStorage.setItem('slSettingsTab', key);
    } catch {}
  };
  if (!root.querySelector('.settings-tabs')) {
    grid.insertAdjacentHTML(
      'beforebegin',
      `<div class="proc-tabs settings-tabs" role="tablist" aria-label="Secções das Definições">${[
        ...SETTINGS_GROUPS.map(([k, label]) => [k, label]),
        ['tudo', 'Ver tudo'],
      ]
        .map(([k, label]) => `<button type="button" data-settings-tab="${k}">${label}</button>`)
        .join('')}</div>`,
    );
    root
      .querySelectorAll('[data-settings-tab]')
      .forEach((b) => (b.onclick = () => show(b.dataset.settingsTab)));
    root.addEventListener('settings:cards-changed', () => show(active));
  }
  show(active);
}

export function createSettingsPage(ctx) {
  const {
    $,
    $$,
    api,
    bytes,
    esc,
    fmtDate,
    modal,
    closeModal,
    toast,
    go,
    file64,
    logout,
    getUser,
    getDesktopLocalMode,
  } = ctx;
  let activeScope = null,
    user = null,
    desktopLocalMode = false;
  const pageActive = () => !activeScope || activeScope.active();
  const readApi = (path, opt = {}) =>
    api(path, activeScope?.signal ? { ...opt, signal: activeScope.signal } : opt);
  async function configureSmtp() {
    const s = await readApi('/email/status').catch((e) => {
      if (e?.name === 'AbortError') throw e;
      return { port: 587, secure: false };
    });
    if (!pageActive()) return;
    modal(
      `<div class="modal-head"><div><h3>Configurar email SMTP</h3>
        <small>A password é protegida pelo Windows para o teu utilizador.</small></div><button class="btn"
        data-close>Fechar</button></div><form id="smtpForm" class="form"><label
        class="full">Servidor SMTP<input id="smtpHost" value="${esc(s.host || '')}"
        placeholder="smtp.office365.com" required></label><label>Porta<input id="smtpPort" type="number"
        value="${Number(s.port || 587)}" required></label><label>TLS direto<select id="smtpSecure"><option
        value="0" ${!s.secure ? 'selected' : ''}>Não (STARTTLS)</option><option value="1"
        ${s.secure ? 'selected' : ''}>Sim (porta 465)</option></select></label><label
        class="full">Utilizador / email<input id="smtpUser" value="${esc(s.user || '')}"
        required></label><label class="full">Remetente<input id="smtpFrom"
        value="${esc(s.from || s.user || '')}" required></label><label
        class="full">Password / App Password<input id="smtpPassword" type="password"
        placeholder="${s.passwordSet ? 'deixa vazio para manter a atual' : 'obrigatória'}"
        ${s.passwordSet ? '' : 'required'}></label><div class="modal-actions full"><button type="button"
        class="btn" data-close>Cancelar</button><button class="btn primary">Guardar configuração</button>
        </div></form>`,
    );
    $('#smtpForm').onsubmit = async (e) => {
      e.preventDefault();
      const data = {
        host: $('#smtpHost').value.trim(),
        port: Number($('#smtpPort').value) || 587,
        user: $('#smtpUser').value.trim(),
        from: $('#smtpFrom').value.trim(),
        secure: $('#smtpSecure').value === '1',
      };
      if ($('#smtpPassword').value) data.password = $('#smtpPassword').value;
      await api('/email/config', { method: 'PUT', json: data });
      closeModal();
      toast('Email SMTP configurado');
      renderSettings();
    };
    guardFormSave($('#smtpForm'), toast);
  }

  async function renderSettings(scope = null) {
    if (scope) {
      activeScope = scope;
      scope.onCleanup?.(() => {
        if (activeScope === scope) activeScope = null;
      });
    }
    if (!pageActive()) return;
    user = getUser();
    desktopLocalMode = getDesktopLocalMode();
    const workspace = await readApi('/ui/workspace/settings');
    const venueCatalog = await loadVenueCatalog(api, workspace.fairs || [], workspace.venueCatalog || []);
    if (!pageActive()) return;
    const n = workspace.network || {},
      diag = workspace.diagnostics || {},
      bkp = workspace.backups || { items: [] },
      smtp = workspace.smtp || { configured: false },
      system = workspace.system || {},
      users = workspace.users || [];
    const perfAll = uiPerfSnapshot().filter((x) => String(x.label || '').startsWith('page:')),
      perfRows = Object.entries(
        Object.groupBy
          ? Object.groupBy(perfAll, (x) => x.page || String(x.label).slice(5))
          : perfAll.reduce((m, x) => ((m[x.page || String(x.label).slice(5)] ??= []).push(x), m), {}),
      )
        .map(([page, xs]) => ({
          page,
          count: xs.length,
          avg: xs.reduce((n, x) => n + Number(x.ms || 0), 0) / xs.length,
          max: Math.max(...xs.map((x) => Number(x.ms || 0))),
        }))
        .sort((a, b) => b.avg - a.avg)
        .slice(0, 8),
      perf = { rows: perfAll, limit: 80 };
    const issues = diag.issues || [],
      warnings = diag.warnings || [],
      topCounts = Object.entries(diag.counts || {})
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12),
      update = system.update || {},
      rollbackUI =
        (update.history || []).find((x) => String(x.id || '') === String(update.rollbackId || '')) || null;
    $('#view').innerHTML =
      `<div class="page-head"><div><h3>Definições & Saúde do Sistema</h3>
        <p>Configuração local, acessos, backups, email e integridade.</p></div><button class="btn"
        id="diagRefresh">Atualizar diagnóstico</button></div>
    <div class="settings-grid">
      <section class="card"><div class="card-head"><h4>Acesso local / rede</h4><span
        class="tag">${esc(user?.role || '')}</span></div><div class="network">
        <code>${esc(n.local)}</code>${(n.lan || []).map((x) => `<code>${esc(x)}</code>`).join('')}${(
          n.tailscale || []
        )
          .map(
            (x) => `<code
        class="tailscale-code">${esc(x)} · Tailscale</code>`,
          )
          .join('')}</div><p
        class="settings-note">${
          n.desktop && !n.lanEnabled
            ? 'Acesso pela rede <b>desligado</b>: só este PC abre a aplicação. Liga-o para usar o telemóvel ou ' +
              'outro PC (Modo Terreno). Em redes públicas, como o Wi-Fi de uma feira, mantém-no desligado.'
            : (n.tailscale || []).length
              ? 'Foi detetado um endereço Tailscale: podes usá-lo noutro dispositivo ligado à mesma rede Tailscale.'
              : 'No ' +
                'telemóvel ou noutro PC da mesma rede, usa um dos endereços LAN. Para acesso fora de casa/escritório, ' +
                'a opção recomendada continua a ser Tailscale.'
        }</p>${
          n.desktop && user?.role === 'admin'
            ? `<div class="actions"><button class="btn" id="netLanToggle" data-lan="${n.lanConfigured ? '0' : '1'}">${
                n.lanConfigured ? 'Desligar acesso pela rede' : 'Ligar acesso pela rede'
              }</button>${
                n.lanConfigured !== n.lanEnabled
                  ? '<span class="tag warn">Reinicia a aplicação para aplicar</span>'
                  : ''
              }</div>`
            : ''
        }</section>
      <section class="card health-card ${diag.ok ? 'healthy' : 'unhealthy'}"><div class="card-head">
        <h4>Saúde do sistema</h4><span class="health-badge">${diag.ok ? 'OK' : 'ATENÇÃO'}</span></div><div
        class="health-metrics"><div><span>Base de Dados</span><b>${diag.integrity?.join(', ') || '—'}</b>
        </div><div><span>BD</span><b>${bytes(diag.databaseBytes)}</b></div><div>
        <span>Ficheiros</span><b>${bytes(diag.filesBytes)}</b></div><div>
        <span>Anexos</span><b>${diag.attachments || 0}</b></div><div>
        <span>Backups</span><b>${diag.backups || 0}</b></div><div>
        <span>Auditoria</span><b>${diag.auditRows || 0}</b></div></div>${
          issues.length
            ? `<div class="health-list bad"><b>${__pl(issues.length, 'problema bloqueante', 'problemas bloqueantes')}</b>${issues
                .slice(0, 8)
                .map((x) => `<span>${esc(x.message)}</span>`)
                .join('')}</div>`
            : '<div class="health-list good"><b>Sem problemas bloqueantes.</b></div>'
        }${
          warnings.length
            ? `<div class="health-list warn"><b>${__pl(warnings.length, 'aviso', 'avisos')}</b>${warnings
                .slice(0, 8)
                .map((x) => `<span>${esc(x.message)}</span>`)
                .join('')}</div>`
            : ''
        }</section>
      <section class="card"><div class="card-head"><h4>Backups</h4>${
        user?.role === 'admin'
          ? '<div ' +
            'class="actions"><button class="btn" id="verifyBackup">Verificar último</button>' +
            '<button class="btn" id="exportBackupNow" title="Cria um backup e descarrega-o num ZIP para guardar numa pen, NAS ou nuvem">⬇ Exportar cópia</button><button class="btn ' +
            'primary" id="backupNow">Criar agora</button></div>'
          : ''
      }</div><p
        class="settings-note">Backup diário automático. Ficam os últimos 14 dias, mais 1 por
        semana (8 semanas) e 1 por mês (6 meses), além dos 10 manuais e dos 5 de segurança mais recentes
        (antes de atualizar ou repor). Uma verificação completa por SHA-256 é executada periodicamente.</p>${
          diag.lastHealthyBackup
            ? `<div
        class="backup-health good">
        <b>Último backup saudável</b><span>${fmtDate(diag.lastHealthyBackup.createdAt)} · ${esc(String(diag.lastHealthyBackup.createdAt).slice(11, 19))} · ${bytes(diag.lastHealthyBackup.size)}</span>
        </div>`
            : '<div class="backup-health warn"><b>Ainda não existe backup marcado como saudável.</b></div>'
        }<div
        class="backup-list">${
          bkp.items
            .slice(0, 8)
            .map(
              (x, i) =>
                `<div class="backup-row"><div>
                <b>${fmtDate(x.createdAt)} · ${esc(String(x.createdAt).slice(11, 19))}</b><small>${esc(x.reason)} ` +
                `· ${bytes(x.size)} ` +
                `· ${x.healthy === true ? '✓ saudável' : x.healthy === false ? '⚠ atenção' : 'não verificado'}</small>
                </div>${
                  user?.role === 'admin'
                    ? `<span class="backup-row-actions"><button class="btn" title="Descarregar este backup (ZIP)"
                data-export-backup="${esc(x.name)}">⬇ Exportar</button><button class="btn ${i === 0 ? '' : 'danger'}"
                data-restore-backup="${esc(x.name)}">Restaurar</button></span>`
                    : ''
                }</div>`,
            )
            .join('') || '<div class="empty">Ainda não existem backups.</div>'
        }</div>${
          user?.role === 'admin'
            ? '<div class="restore-warning">Ao restaurar, o programa cria primeiro ' +
              'um backup de segurança do estado atual. Depois do restauro tens de voltar a ' +
              'entrar.</div>'
            : ''
        }</section>
      <section class="card"><div class="card-head"><h4>Email / SMTP</h4><span
        class="health-badge ${smtp.configured ? '' : 'warn'}">${smtp.configured ? 'CONFIGURADO' : 'OPCIONAL'}</span>
        </div>${
          smtp.configured
            ? `<div class="detail-list"><div>
        <span>Servidor</span><b>${esc(smtp.host)}:${smtp.port}</b></div><div>
        <span>Utilizador</span><b>${esc(smtp.user || '')}</b></div><div>
        <span>Remetente</span><b>${esc(smtp.from || '')}</b></div><div>
        <span>Ligação</span><b>${smtp.secure ? 'TLS direto' : 'STARTTLS'}</b></div></div>`
            : `<p
        class="settings-note">Sem SMTP, o Centro de Comunicação continua a abrir o teu programa de email e WhatsApp. Na versão Desktop podes configurar o envio direto aqui, sem ficheiros .bat.</p>`
        }<div
        class="actions">${user?.role === 'admin' ? '<button class="btn" id="configureSmtp">Configurar SMTP</button>' : ''}<button
        class="btn" id="openCommunications">Abrir Comunicação</button></div></section>
      ${
        user?.role === 'admin' && !desktopLocalMode
          ? `<section class="card settings-users"><div
        class="card-head"><div><h4>Utilizadores</h4><small>Admin · Editor · Consulta</small></div><button
        class="btn primary" id="newUser">+ Utilizador</button></div><div
        class="user-admin-list">${users
          .map(
            (x) => `<div>
        <span><b>${esc(x.displayName)}</b><small>${esc(x.email)}</small></span><span
        class="tag">${esc(x.role)}</span><span
        class="${x.active ? 'good' : 'bad'}">${x.active ? 'Ativo' : 'Inativo'}</span><button class="btn"
        data-user-edit="${esc(x.id)}">Editar</button></div>`,
          )
          .join('')}</div></section>`
          : ''
      }
      <section class="card"><h4>Distribuição dos dados</h4><div class="count-grid">${topCounts.map(([k, v]) => `<div><span>${esc(k)}</span><b>${v}</b></div>`).join('')}</div></section>
      <section class="card update-card"><div class="card-head"><div><h4>Versão & Atualizações</h4>
        <small>Instala uma vez; depois atualiza por ficheiros .slupdate dentro da aplicação.</small>
        </div>${
          user?.role === 'admin'
            ? '<div class="actions"><button class="btn" ' +
              'id="openProgramFolder">Pasta</button><button class="btn primary" id="selectUpdate">↻ Atualizar ' +
              'aplicação</button></div>'
            : ''
        }</div>
        <div class="detail-list"><div>
          <span>Versão instalada</span><b>${esc(update.currentVersion || system.version || '—')}</b></div>
          <div><span>Schema interno</span><b>v${update.currentSchema ?? system.schema?.current ?? 0}</b></div>
          <div><span>Canal</span><b>Stable</b></div><div>
          <span>Última atualização</span><b>${update.history?.[0]?.updatedAt ? fmtDate(update.history[0].updatedAt) : '—'}</b>
          </div></div>
        ${
          update.staged
            ? `<div class="update-ready"><div><span>ATUALIZAÇÃO VALIDADA</span>
              <h4>v${esc(update.staged.summary?.version || '')}</h4>
              <small>${update.staged.summary?.fileCount || 0} ficheiros · ${bytes(update.staged.summary?.totalBytes || 0)} · schema v${update.staged.summary?.schemaVersion || 0}</small>
              </div>${
                (update.staged.summary?.releaseNotes || []).length
                  ? `<div class="update-release-notes">${update.staged.summary.releaseNotes
                      .slice(0, 8)
                      .map((x) => `<span>✓ ${esc(x)}</span>`)
                      .join('')}</div>`
                  : ''
              }<div class="actions"><button class="btn danger" id="clearUpdate">Cancelar</button><button class="btn primary" id="installUpdate">Instalar agora</button></div></div>`
            : `<div class="update-drop">
              <b>Como nas atualizações do Equilíbrio</b><span>Quando receberes uma nova versão, seleciona o ficheiro ` +
              `<strong>.slupdate</strong> aqui ou no botão “↻ Atualizar aplicação” do menu lateral. O Stand Logistics valida o ` +
              `pacote antes de permitir a ` +
              `instalação.</span>${user?.role === 'admin' ? '<button class="btn primary" id="selectUpdate2">Selecionar .slupdate</button>' : ''}</div>`
        }
        ${
          update.recoveryNeeded
            ? `<div class="update-last-result warn">
          <b>Atualização interrompida</b><span>O processo anterior terminou sem concluir. Recupera o programa antes de atualizar novamente.</span><button
          class="btn primary" id="recoverUpdate">Recuperar atualização</button>
          </div>`
            : ''
        }${
          update.busy && !update.recoveryNeeded
            ? `<p
          class="settings-note">A validar o arranque após a atualização. Aguarda alguns segundos e atualiza esta página antes de iniciar outro processo.</p>`
            : ''
        }
        ${
          update.result
            ? `<div
          class="update-last-result ${String(update.result.status || '').includes('success') ? 'good' : String(update.result.status || '').includes('failed') ? 'bad' : 'warn'}">
          <b>Último processo: ${esc(update.result.status || '')}</b>` +
              `<span>${esc(update.result.from || '')} ${update.result.to ? `→ ${esc(update.result.to)}` : ''} ` +
              `· ${update.result.at ? esc(String(update.result.at).replace('T', ' ').slice(0, 19)) : '—'}</span>
          </div>`
            : ''
        }
        ${
          update.canRollback && rollbackUI && user?.role === 'admin'
            ? `<div class="rollback-card"><div>
          <b>Rollback disponível</b><span>Podes voltar de v${esc(rollbackUI.to || '')} para v${esc(rollbackUI.from || '')} sem substituir os dados atuais.</span>
          </div><button class="btn" id="rollbackUpdate">↶ Voltar para v${esc(rollbackUI.from || '')}</button>
          </div>`
            : ''
        }
        ${
          (update.history || []).length
            ? `<details class="update-history"><summary>Histórico de atualizações (${update.history.length})</summary>${update.history
                .slice(0, 8)
                .map(
                  (x) =>
                    `<div><span>${x.type === 'rollback' ? '↶' : '↻'} ${esc(x.from || '—')} → ${esc(x.to || '—')}</span><small>${esc(
                      String(x.updatedAt || '')
                        .replace('T', ' ')
                        .slice(0, 19),
                    )}</small></div>`,
                )
                .join('')}</details>`
            : ''
        }
      </section>

      ${
        desktopLocalMode
          ? `<section class="card local-access-card"><div class="card-head"><div>
        <h4>Acesso à aplicação</h4><small>Modo local sem login</small></div><span
        class="tag good">ATIVO</span></div><p
        class="settings-note">O Stand Logistics abre diretamente neste PC, sem email ou password. A autenticação e o ` +
            `multiutilizador ficaram <b>em pausa</b> e podem ser reativados mais tarde sem reconstruir os dados.</p>
        </section>`
          : `<section class="card"><h4>Alterar password</h4><form id="pwdForm" class="form"><label
        class="full">Password atual<input id="pwdCurrent" type="password" required></label><label
        class="full">Nova password<input id="pwdNext" type="password" minlength="10" required></label><div
        class="modal-actions full"><button class="btn primary">Alterar</button></div></form></section>`
      }
      <section class="card"><div class="card-head"><h4>Aplicação Desktop</h4><div class="actions"><button
        class="btn"
        id="openSetupConfig">Configuração base</button>${user?.role === 'admin' ? '<button class="btn" id="openDataFolder">Abrir pasta de dados</button>' : ''}</div>
        </div><p class="settings-note"><b>${system.desktop ? 'Electron Desktop' : 'Servidor local'}</b>
        <br>Dados: <b>${esc(system.dataDir || '')}</b><br>Ficheiros: <b>${esc(system.filesDir || '')}</b>
        <br>Backups: <b>${esc(system.backupDir || '')}</b>
        <br>Programa: <b>${esc(system.programRoot || '')}</b>
        <br>Memória backend: <b>${bytes(system.memory?.rss || 0)}</b> RSS · <b>${bytes(system.memory?.heapUsed || 0)}</b> ` +
      `heap<br>Os dados ficam separados dos ficheiros do programa e não são substituídos pelas atualizações.</p>
        </section>
      <section class="card"><div class="card-head"><div><h4>Performance da sessão</h4>
        <small>Últimas ${perf.rows?.length || 0} renderizações de página · máximo ${perf.limit || 60} amostras.</small>
        </div><span class="tag">renderer</span></div>${
          perfRows.length
            ? `<div
        class="detail-list">${perfRows
          .map(
            (x) => `<div>
        <span>${esc(x.page)}</span><b>${Number(x.avg || 0).toFixed(1)} ms</b><small>máx. ${Number(x.max || 0).toFixed(1)} · ${__pl(x.count, 'amostra', 'amostras')}</small>
        </div>`,
          )
          .join('')}</div>`
            : '<p class="settings-note">Ainda não há medições suficientes nesta sessão.</p>'
        }</section>
      ${renderVenueCatalogCardHtml(venueCatalog.entries, { esc, canEdit: user?.role !== 'viewer' })}
    </div>`;
    bindVenueCatalogCard($('#view'), {
      api,
      esc,
      modal,
      closeModal,
      toast,
      entries: venueCatalog.entries,
      onChanged: () => renderSettings(activeScope),
    });
    applySettingsTabs($('#view'));
    $('#diagRefresh').onclick = () => renderSettings();
    if ($('#netLanToggle'))
      $('#netLanToggle').onclick = async () => {
        const lan = $('#netLanToggle').dataset.lan === '1';
        if (
          lan &&
          !confirm(
            'Ligar o acesso pela rede? Outros dispositivos na mesma rede passam a ver o ecrã de login. ' +
              'Usa-o só em redes de confiança (escritório, hotspot próprio, Tailscale). Fica ativo depois de reiniciar a aplicação.',
          )
        )
          return;
        try {
          const r = await api('/system/network-access', { method: 'POST', json: { lan } });
          toast(r.restartRequired ? 'Guardado. Reinicia a aplicação para aplicar.' : 'Guardado.');
          renderSettings();
        } catch (e) {
          toast('Não foi possível alterar o acesso pela rede: ' + e.message);
        }
      };
    if ($('#backupNow'))
      $('#backupNow').onclick = async () => {
        await api('/backup', { method: 'POST' });
        toast('Backup criado');
        renderSettings();
      };
    const exportBackup = async (name) => {
      try {
        const r = await api('/backup/download-ticket', { method: 'POST', json: { name } });
        const a = document.createElement('a');
        a.href = `/api/backup/download?ticket=${encodeURIComponent(r.ticket)}`;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast('A descarregar o backup (ZIP): escolhe onde o guardar.');
      } catch (e) {
        toast('Erro ao exportar o backup: ' + (e?.message || e));
      }
    };
    $$('[data-export-backup]').forEach((b) => (b.onclick = () => exportBackup(b.dataset.exportBackup)));
    if ($('#exportBackupNow'))
      $('#exportBackupNow').onclick = async () => {
        toast('A criar backup…');
        try {
          await api('/backup', { method: 'POST' });
          const list = await api('/backups');
          const newest = list.items?.[0]?.name;
          if (newest) await exportBackup(newest);
        } catch (e) {
          toast('Erro ao criar o backup: ' + (e?.message || e));
        }
      };
    if ($('#verifyBackup'))
      $('#verifyBackup').onclick = async () => {
        toast('A verificar backup…');
        const r = await api('/backup/verify-latest', { method: 'POST' });
        toast(
          r.ok
            ? 'Backup verificado e saudável'
            : `Backup com ${__pl(r.issues?.length || 0, 'problema', 'problemas')}`,
        );
        renderSettings();
      };
    if ($('#openSetupConfig')) $('#openSetupConfig').onclick = () => go('setup');
    if ($('#openDataFolder'))
      $('#openDataFolder').onclick = async () => {
        const r = await api('/system/open-data', { method: 'POST' });
        if (r.path) toast(r.path);
      };
    if ($('#openProgramFolder'))
      $('#openProgramFolder').onclick = async () => {
        const r = await api('/system/open-root', { method: 'POST' });
        if (r.path) toast(r.path);
      };
    if ($('#configureSmtp')) $('#configureSmtp').onclick = () => configureSmtp();
    if ($('#selectUpdate')) $('#selectUpdate').onclick = () => chooseUpdatePackage();
    if ($('#selectUpdate2')) $('#selectUpdate2').onclick = () => chooseUpdatePackage();
    if ($('#installUpdate'))
      $('#installUpdate').onclick = () => installStagedUpdate(update.staged?.summary?.version || '');
    if ($('#clearUpdate'))
      $('#clearUpdate').onclick = async () => {
        await api('/update/clear', { method: 'POST' });
        toast('Atualização removida');
        renderSettings();
      };
    if ($('#recoverUpdate'))
      $('#recoverUpdate').onclick = async () => {
        await api('/update/recover', { method: 'POST' });
        toast('Recuperação iniciada; a aplicação vai reiniciar.');
      };
    if ($('#rollbackUpdate'))
      $('#rollbackUpdate').onclick = () =>
        rollbackLastUpdate(update.rollbackId, rollbackUI?.from || 'versão anterior');
    $('#openCommunications').onclick = () => go('communications');
    $$('[data-restore-backup]').forEach(
      (b) =>
        (b.onclick = async () => {
          const name = b.dataset.restoreBackup;
          if (!confirm('Restaurar este backup? O estado atual será guardado antes do restauro.')) return;
          if (!confirm('Confirma novamente: os dados atuais serão substituídos pelos dados deste backup.'))
            return;
          b.disabled = true;
          b.textContent = 'A restaurar…';
          try {
            await api('/backup/restore', { method: 'POST', json: { name } });
            toast('Restauro concluído. A reiniciar a aplicação…');
            setTimeout(() => (desktopLocalMode ? location.reload() : logout(false)), 800);
          } catch (e) {
            toast('Falha no restauro: ' + e.message);
            renderSettings();
          }
        }),
    );
    if ($('#pwdForm'))
      $('#pwdForm').onsubmit = async (e) => {
        e.preventDefault();
        await api('/auth/password', {
          method: 'POST',
          json: { current: $('#pwdCurrent').value, next: $('#pwdNext').value },
        });
        toast('Password alterada');
        $('#pwdForm').reset();
      };
    if ($('#newUser')) $('#newUser').onclick = () => editSystemUser();
    $$('[data-user-edit]').forEach((b) => (b.onclick = () => editSystemUser(b.dataset.userEdit, users)));
  }

  async function chooseUpdatePackage() {
    user = getUser();
    if (user?.role !== 'admin') {
      toast('Apenas o perfil Admin pode instalar atualizações.');
      return;
    }
    const input = $('#updatePackageFile');
    if (!input) {
      toast('Não foi possível abrir o seletor de atualização.');
      return;
    }
    input.value = '';
    input.click();
  }
  async function stageSelectedUpdate(file) {
    if (!file) return;
    if (
      !String(file.name || '')
        .toLowerCase()
        .endsWith('.slupdate')
    ) {
      toast('Seleciona um ficheiro .slupdate');
      return;
    }
    toast('A validar atualização…');
    try {
      const r = await api('/update/stage', {
        method: 'POST',
        json: { fileName: file.name, dataBase64: await file64(file) },
      });
      toast(`v${r.summary?.version || ''} pronta para instalar`);
      await go('settings');
    } catch (e) {
      toast(
        String(e.message).startsWith('update_invalid_base64:')
          ? 'O pacote contém um ficheiro inválido. Seleciona novamente o pacote original.'
          : 'Atualização rejeitada: ' + e.message,
      );
    }
  }
  async function waitForAppRestart(expectedVersion) {
    let tries = 0;
    const check = async () => {
      tries++;
      try {
        const r = await fetch('/api/health?restart=' + Date.now(), { cache: 'no-store' });
        if (r.ok) {
          const b = await r.json();
          if (!expectedVersion || String(b.version || '').startsWith(String(expectedVersion))) {
            location.reload();
            return;
          }
        }
      } catch {}
      if (tries < 50) setTimeout(check, 1000);
      else if ($('#view'))
        $('#view').innerHTML = `<div class="update-progress-card bad"><div class="update-spinner">!</div>
            <h3>Não foi possível confirmar o novo arranque</h3>
            <p>Os teus dados continuam protegidos. Fecha e volta a abrir o Stand Logistics. Se necessário, consulta o resultado da atualização nas Definições.</p>
            <button class="btn primary" id="retryUpdateHealth">Tentar novamente</button></div>`;
      if (tries >= 50) $('#retryUpdateHealth')?.addEventListener('click', () => location.reload());
    };
    setTimeout(check, 1600);
  }
  async function installStagedUpdate(version) {
    if (
      !confirm(
        `Instalar a atualização v${version}?\n\nO Stand Logistics vai criar um backup, fechar durante alguns segundos e abrir novamente.`,
      )
    )
      return;
    try {
      await api('/update/install', { method: 'POST', json: {} });
      $('#view').innerHTML = `<div class="update-progress-card"><div class="update-spinner">↻</div>
          <h3>A instalar v${esc(version)}</h3>
          <p>Backup criado. A substituir apenas os ficheiros da aplicação…</p><div
          class="update-progress-line"><i></i></div>
          <small>O Stand Logistics vai reiniciar automaticamente.</small></div>`;
      waitForAppRestart(version);
    } catch (e) {
      toast('Não foi possível iniciar a atualização: ' + e.message);
      if (pageActive()) renderSettings(activeScope);
    }
  }
  async function rollbackLastUpdate(id, toVersion) {
    if (
      !confirm(
        `Voltar para a versão ${toVersion}?\n\nSerá criado um backup dos dados atuais antes do rollback.`,
      )
    )
      return;
    try {
      await api('/update/rollback', { method: 'POST', json: { id } });
      $('#view').innerHTML = `<div class="update-progress-card"><div class="update-spinner">↶</div>
          <h3>A repor ${esc(toVersion)}</h3><p>A restaurar o programa anterior sem tocar nos teus dados…</p>
          <div class="update-progress-line"><i></i></div></div>`;
      waitForAppRestart(toVersion);
    } catch (e) {
      toast('Rollback não iniciado: ' + e.message);
      if (pageActive()) renderSettings(activeScope);
    }
  }

  async function editSystemUser(id = '', cached = []) {
    const old = id
      ? cached.find((x) => String(x.id) === String(id)) ||
        (await api('/users')).items.find((x) => String(x.id) === String(id))
      : { displayName: '', email: '', role: 'viewer', active: true };
    modal(
      `<div class="modal-head"><h3>${id ? 'Editar utilizador' : 'Novo utilizador'}</h3><button class="btn"
        data-close>Fechar</button></div><form id="systemUserForm" class="form"><label class="full">Nome<input
        id="suName" value="${esc(old.displayName || '')}" required></label><label class="full">Email<input
        id="suEmail" type="email" value="${esc(old.email || '')}" required></label><label>Perfil<select
        id="suRole"><option value="admin" ${old.role === 'admin' ? 'selected' : ''}>Admin</option><option
        value="editor" ${old.role === 'editor' ? 'selected' : ''}>Editor</option><option value="viewer"
        ${old.role === 'viewer' ? 'selected' : ''}>Consulta</option></select></label><label>Estado<select
        id="suActive"><option value="1" ${old.active !== false ? 'selected' : ''}>Ativo</option><option
        value="0" ${old.active === false ? 'selected' : ''}>Inativo</option></select></label><label
        class="full">${id ? 'Nova password (opcional)' : 'Password'}<input id="suPassword" type="password"
        minlength="10" ${id ? '' : 'required'} placeholder="mínimo 10 caracteres"></label><div
        class="profile-help full">
        <b>Admin</b> gere utilizadores, regras, backups e todos os dados. <b>Editor</b> pode trabalhar normalmente, mas não gerir segurança/backups. <b>Consulta</b> é só leitura.</div>
        <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button
        class="btn primary">Guardar</button></div></form>`,
    );
    $('#systemUserForm').onsubmit = async (e) => {
      e.preventDefault();
      const data = {
        displayName: $('#suName').value.trim(),
        email: $('#suEmail').value.trim(),
        role: $('#suRole').value,
        active: $('#suActive').value === '1',
      };
      if ($('#suPassword').value) data.password = $('#suPassword').value;
      if (id) await api('/users/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      else await api('/users', { method: 'POST', json: data });
      closeModal();
      toast('Utilizador guardado');
      renderSettings();
    };
    guardFormSave($('#systemUserForm'), toast);
  }
  return {
    renderSettings,
    configureSmtp,
    editSystemUser,
    chooseUpdatePackage,
    stageSelectedUpdate,
    dispose() {
      activeScope = null;
      user = null;
    },
  };
}
