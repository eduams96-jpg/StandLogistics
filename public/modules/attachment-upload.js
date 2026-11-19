export async function uploadBinaryAttachment(file, meta = {}, opt = {}) {
  if (!file) throw new Error('file_required');
  if (file.size > 25 * 1024 * 1024) throw new Error('file_too_large');
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({
    ...meta,
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
  }))
    if (v !== '' && v != null) q.set(k, String(v));
  const headers = { 'Content-Type': file.type || 'application/octet-stream' };
  if (opt.token) headers.Authorization = `Bearer ${opt.token}`;
  const r = await fetch('/api/attachments/raw?' + q.toString(), {
    method: 'POST',
    headers,
    body: file,
    signal: opt.signal,
  });
  let b;
  try {
    b = await r.json();
  } catch {
    b = await r.text();
  }
  if (!r.ok)
    throw Object.assign(new Error(b?.error || b?.message || `HTTP ${r.status}`), { status: r.status });
  return b;
}
