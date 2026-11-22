import { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2, StickyNote } from 'lucide-react';
import { api, fmtDate } from '../lib/api.js';
import { Drawer } from './Drawer.jsx';

export function NotesDrawer({ open, fairId = '', fairName = '', onClose }) {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    if (!open) return;
    setLoading(true);
    api('/records/note')
      .then((res) => {
        const all = (res.items || []).filter((n) => !n.archived);
        const scoped = fairId ? all.filter((n) => n.fairId === fairId) : all;
        setNotes(scoped);
      })
      .finally(() => setLoading(false));
  }, [open, fairId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAdd(e) {
    e.preventDefault();
    if (!text.trim() && !title.trim()) return;
    setSaving(true);
    try {
      await api('/records/note', {
        method: 'POST',
        json: {
          fairId: fairId || '',
          fairName: fairName || '',
          title: title.trim() || 'Nota rápida',
          body: text.trim(),
        },
      });
      setTitle('');
      setText('');
      load();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    await api(`/records/note/${encodeURIComponent(id)}`, { method: 'DELETE' });
    load();
  }

  return (
    <Drawer
      open={open}
      title={fairId ? `Notas · ${fairName || 'Feira'}` : 'Bloco de Notas Global'}
      subtitle="Notas operacionais rápidas guardadas na base de dados"
      onClose={onClose}
    >
      <form onSubmit={handleAdd} className="space-y-2 pb-4 mb-4 border-b border-zinc-100">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Título (opcional)"
          className="w-full border border-zinc-200 rounded-md px-3 py-1.5 text-[12.5px] outline-none focus:border-zinc-500"
        />
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Escreve uma nota rápida…"
          className="w-full border border-zinc-200 rounded-md px-3 py-1.5 text-[12.5px] outline-none focus:border-zinc-500"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || (!text.trim() && !title.trim())}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 text-white text-[12px] font-medium hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Guardar Nota
          </button>
        </div>
      </form>

      {loading ? (
        <div className="text-[12px] text-zinc-400">A carregar notas…</div>
      ) : !notes.length ? (
        <div className="py-8 text-center text-zinc-400 text-[12.5px] space-y-1.5">
          <StickyNote className="w-6 h-6 mx-auto opacity-40" />
          <div>Sem notas registadas.</div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {notes.map((n) => (
            <div key={n.id} className="p-3 rounded-lg border border-zinc-200/80 bg-zinc-50/50 group">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-[12.5px] text-zinc-900">{n.title || 'Nota'}</div>
                <button
                  type="button"
                  onClick={() => handleDelete(n.id)}
                  title="Remover nota"
                  className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              {n.body && <div className="text-[12px] text-zinc-700 whitespace-pre-wrap mt-1">{n.body}</div>}
              <div className="text-[10.5px] text-zinc-400 mt-2 flex items-center justify-between">
                <span>{n.fairName || 'Global'}</span>
                <span className="tabular-nums">{fmtDate(n.updatedAt || n.createdAt)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </Drawer>
  );
}
