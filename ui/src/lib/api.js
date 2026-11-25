export function getToken() {
  return localStorage.getItem('slLiteToken') || '';
}

export function setToken(t) {
  if (t) localStorage.setItem('slLiteToken', t);
  else localStorage.removeItem('slLiteToken');
}

export async function api(path, { method = 'GET', json, body, signal } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const init = { method, headers, signal, body };
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(json);
  }
  const res = await fetch('/api' + path, init);
  let data = {};
  try {
    data = await res.json();
  } catch {
    if (res.ok) throw new Error('O servidor devolveu uma resposta inválida.');
  }
  if (!res.ok || data?.ok === false) {
    const err = new Error(data?.error || data?.message || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function dateOnly(value) {
  const day = String(value ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
  const date = new Date(day + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day ? day : '';
}

export function fmtDate(v) {
  const s = dateOnly(v);
  if (!s) return '-';
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}

export function euro(n) {
  return Number(n || 0).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
}
