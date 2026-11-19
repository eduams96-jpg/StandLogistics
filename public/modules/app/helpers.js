// Auxiliares partilhados: navegação com filtros, validação de datas, CSV, downloads e ficheiros.
import { normalizePage } from '../lazy-ui.js';
import { toast } from './chrome.js';
import { api } from './data-access.js';
import { go } from './hooks.js';
import { setUiFilter } from './local-store.js';

export async function goScoped(page, fairId) {
  const id = String(fairId || ''),
    filters =
      page === 'finance'
        ? { finFair: id, moneyTab: 'cost' }
        : page === 'planning'
          ? { planFair: id }
          : page === 'procurement'
            ? { procTab: 'rfq', rfqFair: id, invoiceFair: id, moneyTab: 'rfq' }
            : {};
  for (const [key, value] of Object.entries(filters)) setUiFilter(key, value);
  return go(normalizePage(page));
}
export function validateDateRange(start, end, label = 'Datas') {
  if (start && end && (/T/.test(end) ? String(end) : end + 'T99') < String(start)) {
    toast(`${label}: a data final não pode ser anterior à inicial.`);
    return false;
  }
  return true;
}
export function validateFairSchedule(f) {
  const pairs = [
    ['Antecipação', f.anticipationStart, f.anticipationEnd],
    ['Montagem', f.buildStart, f.buildEnd],
    ['Feira', f.eventStart, f.eventEnd],
    ['Desmontagem', f.dismantleStart, f.dismantleEnd],
  ];
  for (const [label, a, z] of pairs) if (!validateDateRange(a, z, label)) return false;
  const ordered = [f.anticipationStart, f.buildStart, f.eventStart, f.dismantleStart].filter(Boolean);
  for (let i = 1; i < ordered.length; i++)
    if (ordered[i] < ordered[i - 1]) {
      toast('Revê a sequência das fases da Feira: existem datas fora de ordem.');
      return false;
    }
  return true;
}
export function csvCell(v) {
  const s = String(v ?? '');
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function downloadText(name, text, type = 'text/plain;charset=utf-8') {
  const b = new Blob([text], { type }),
    u = URL.createObjectURL(b),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1200);
}
export function file64(f) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = rej;
    r.readAsDataURL(f);
  });
}
export async function downloadAuth(path) {
  const m = String(path || '').match(/^\/attachments\/([^/]+)\/download$/);
  if (!m) return toast('Download inválido');
  try {
    const r = await api(`/attachments/${encodeURIComponent(decodeURIComponent(m[1]))}/download-ticket`, {
        method: 'POST',
      }),
      a = document.createElement('a');
    a.href = `/api/attachments/download?ticket=${encodeURIComponent(r.ticket)}`;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    return toast('Erro no download');
  }
}
