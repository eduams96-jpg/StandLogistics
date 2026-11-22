export function getToken() {
  return localStorage.getItem('slLiteToken') || '';
}

export function setToken(t) {
  if (t) localStorage.setItem('slLiteToken', t);
  else localStorage.removeItem('slLiteToken');
}

export async function api(path, { method = 'GET', json, signal } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const init = { method, headers, signal };
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(json);
  }
  const res = await fetch('/api' + path, init);
  let data = {};
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) {
    const err = new Error(data.error || data.message || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function fmtDate(v) {
  const s = String(v || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '—';
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}

export function euro(n) {
  return Number(n || 0).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
}
