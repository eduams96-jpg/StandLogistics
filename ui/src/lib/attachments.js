import { api } from './api.js';

export async function openAttachment(attachmentId, { inline = true } = {}) {
  const res = await api(`/attachments/${encodeURIComponent(attachmentId)}/download-ticket`, { method: 'POST' });
  if (!res?.ticket) return;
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
