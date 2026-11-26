// Cartão «Base de dados» da página Dados: mostra a pasta e, no Desktop, permite escolher outra.
const REASONS = {
  not_empty:
    'Essa pasta tem outros ficheiros e não tem uma base de dados Stand Logistics. Escolhe uma pasta vazia ou uma que já tenha stand-logistics.db.',
  missing: 'Essa pasta não existe.',
  reserved: 'Essa pasta é usada internamente pela app (backups, atualizações ou registos). Escolhe outra.',
  invalid: 'Pasta inválida.',
};

export function dataDirWarning(info, esc = (s) => s) {
  if (!info?.fallback) return '';
  const why = info.reason === 'missing' ? 'já não existe' : 'não pôde ser lida';
  return `<div class="data-advanced-note warn"><b>Atenção:</b> a pasta de dados escolhida ${why}; está a ser usada a pasta por omissão (${esc(info.dir)}).</div>`;
}

export async function mountDataDirCard(el, { api, esc, toast = () => {} }) {
  if (!el) return;
  const desktop = window.standDesktop;
  let info = null;
  let dir = '';
  try {
    if (desktop?.dataDirInfo) info = await desktop.dataDirInfo();
    dir = info?.dir || (await api('/system/status')).dataDir || '';
  } catch {}
  const canChoose = !!desktop?.chooseDataDir;
  el.innerHTML = `<div class="card-head"><div><h4>🗄 Base de dados</h4>
    <small>Pasta onde estão a base de dados e os anexos.</small></div></div>
    <div class="data-stat-list"><div class="data-stat-row"><span>Pasta atual</span><b>${esc(dir || '—')}</b></div></div>
    ${dataDirWarning(info, esc)}
    ${info?.pending ? `<div class="data-advanced-note">Muda para <b>${esc(info.pending)}</b> ao reiniciar.</div>` : ''}
    ${
      canChoose
        ? `<div class="data-backup-actions"><button class="btn" id="dataDirChoose">Escolher outra pasta…</button></div>
    <div class="data-advanced-note">A pasta tem de estar vazia ou já conter uma base Stand Logistics. Nada é apagado nem substituído; a app reinicia para usar a nova pasta.</div>`
        : ''
    }`;
  const btn = el.querySelector('#dataDirChoose');
  if (btn)
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        const r = await desktop.chooseDataDir();
        if (r?.canceled) return;
        if (!r?.ok) return toast(REASONS[r?.reason] || 'Não foi possível usar essa pasta.');
        toast(
          r.cleared
            ? 'Voltou à pasta por omissão.'
            : r.unchanged
              ? 'Essa já é a pasta em uso.'
              : r.restarting
                ? 'A reiniciar…'
                : 'Pasta guardada: reinicia a app para a usar.',
        );
        if (!r.restarting) mountDataDirCard(el, { api, esc, toast });
      } catch (e) {
        toast('Não foi possível mudar a pasta: ' + (e?.message || e));
      } finally {
        btn.disabled = false;
      }
    };
}
