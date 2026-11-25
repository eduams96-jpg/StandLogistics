import { api } from './api.js';

export function uploadFairAttachment(fairId, file) {
  if (!file.size) throw new Error('O ficheiro está vazio.');
  if (file.size > 25 * 1024 * 1024) throw new Error('O ficheiro excede o limite de 25 MB.');
  const params = new URLSearchParams({
    entityType: 'fair',
    entityId: fairId,
    fairId,
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
  });
  return api('/attachments/raw?' + params, { method: 'POST', body: file });
}

export async function openAttachment(attachmentId, { inline = true } = {}) {
  const res = await api(`/attachments/${encodeURIComponent(attachmentId)}/download-ticket`, { method: 'POST' });
  if (!res?.ticket) throw new Error('O servidor não devolveu uma autorização de descarga.');
  const url = `/api/attachments/download?ticket=${encodeURIComponent(res.ticket)}${inline ? '&inline=1' : ''}`;
  if (inline) {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = res.fileName || 'ficheiro';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}

export async function deleteAttachment(attachmentId) {
  await api(`/attachments/${encodeURIComponent(attachmentId)}`, { method: 'DELETE' });
}
