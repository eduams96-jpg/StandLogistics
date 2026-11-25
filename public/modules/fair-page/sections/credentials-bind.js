// Interação do cartão inline "🪪 Credenciação & Passes" na ficha da Feira.
import { credStateCls } from './credentials.js';
import { uploadBinaryAttachment } from '../../attachment-upload.js';
import { __pl } from '../pl.js';

export function bindCredentialsSection(fid, { api, toast, getToken }, d, reload) {
  const sec = document.getElementById('fairSecCredentials');
  if (!sec) return;

  const paint = (el) => {
    if (el) el.dataset.state = credStateCls(el.value);
  };

  sec.addEventListener('change', (e) => {
    const sel = e.target;
    if (sel.matches('.cred-state')) paint(sel);
  });

  let pendingAttach = null;
  const fileIn = sec.querySelector('#fairCredFileInput');
  if (fileIn) {
    fileIn.onchange = async () => {
      const files = [...(fileIn.files || [])];
      if (!files.length || !pendingAttach) return;
      let done = 0;
      for (const file of files) {
        if (file.size > 25 * 1024 * 1024) {
          toast(`${file.name}: máximo 25 MB`);
          continue;
        }
        await uploadBinaryAttachment(
          file,
          {
            entityType: pendingAttach.entityType,
            entityId: pendingAttach.entityId,
            workerId: pendingAttach.workerId || undefined,
            fairId: fid,
            category: 'Credencial / Acesso',
          },
          { token: getToken?.() },
        );
        done++;
      }
      fileIn.value = '';
      pendingAttach = null;
      if (done) {
        toast(__pl(done, 'passe anexado', 'passes anexados'));
        await reload(fid);
      }
    };
  }

  sec.addEventListener('click', (e) => {
    const attBtn = e.target.closest('[data-cred-attach]');
    if (!attBtn || !fileIn) return;
    const [entityType, entityId, workerId] = String(attBtn.dataset.credAttach || '').split('|');
    if (!entityType || !entityId) return;
    pendingAttach = { entityType, entityId, workerId: workerId || '' };
    fileIn.click();
  });

  const bindBulk = (selectId, targetSel) => {
    const el = sec.querySelector(`#${selectId}`);
    if (!el) return;
    el.onchange = () => {
      const v = el.value;
      if (!v) return;
      sec.querySelectorAll(targetSel).forEach((s) => {
        s.value = v;
        paint(s);
      });
      el.value = '';
    };
  };
  bindBulk('credCardAllTeam', '.cred-team-status');
  bindBulk('credCardAllExh', '.cred-exh-status');
  bindBulk('credCardAllTruck', '.cred-truck-status');

  const saveBtn = sec.querySelector('#fairCredSaveBtn');
  if (!saveBtn) return;
  saveBtn.onclick = async () => {
    saveBtn.disabled = true;
    try {
      const teamMap = new Map((d.fair_team || []).map((x) => [String(x.id), x]));
      const truckMap = new Map((d.truck || []).map((x) => [String(x.id), x]));
      const ops = [];

      sec.querySelectorAll('tr[data-cred-card-team]').forEach((row) => {
        const id = row.dataset.credCardTeam;
        const old = teamMap.get(String(id));
        if (!old) return;
        const badgeStatus = row.querySelector('.cred-team-status')?.value || 'Por pedir';
        const badgeRef = row.querySelector('.cred-team-ref')?.value?.trim() || '';
        const exhibitorBadgeStatus = row.querySelector('.cred-exh-status')?.value || 'Não aplicável';
        const exhibitorBadgeRef = row.querySelector('.cred-exh-ref')?.value?.trim() || '';
        ops.push(
          api('/records/fair_team/' + encodeURIComponent(id), {
            method: 'PATCH',
            json: {
              ...old,
              badgeType: 'Montagem / Desmontagem',
              badgeStatus,
              badgeRef,
              exhibitorBadgeStatus,
              exhibitorBadgeRef,
            },
          }),
        );
      });

      sec.querySelectorAll('tr[data-cred-card-truck]').forEach((row) => {
        const id = row.dataset.credCardTruck;
        const old = truckMap.get(String(id));
        if (!old) return;
        const passStatus = row.querySelector('.cred-truck-status')?.value || 'Por pedir';
        const passSlot = row.querySelector('.cred-truck-slot')?.value?.trim() || '';
        const passRef = row.querySelector('.cred-truck-ref')?.value?.trim() || '';
        ops.push(
          api('/records/truck/' + encodeURIComponent(id), {
            method: 'PATCH',
            json: { ...old, passStatus, passSlot, passRef },
          }),
        );
      });

      await Promise.all(ops);
      toast('Credenciação guardada com sucesso!');
      await reload(fid);
    } finally {
      saveBtn.disabled = false;
    }
  };
}
