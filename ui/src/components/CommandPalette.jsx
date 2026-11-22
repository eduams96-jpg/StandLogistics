import { useEffect, useState, useRef } from 'react';
import { Search, Globe, Zap, ArrowRight } from 'lucide-react';
import { api } from '../lib/api.js';
import { Avatar } from './Avatar.jsx';

export function CommandPalette({ open, onClose, onOpenFair, onNavigate }) {
  const [q, setQ] = useState('');
  const [fairs, setFairs] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setQ('');
    setTimeout(() => inputRef.current?.focus(), 20);
    api('/records/fair?archived=0')
      .then((res) => setFairs(res.items || []))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onClose(open ? false : true);
      } else if (e.key === 'Escape' && open) {
        onClose(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const ql = q.trim().toLowerCase();
  const matchedFairs = fairs
    .filter((f) => !ql || `${f.name || ''} ${f.city || ''} ${f.country || ''}`.toLowerCase().includes(ql))
    .slice(0, 6);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4">
      <div className="fixed inset-0 bg-zinc-950/25 backdrop-blur-[1px]" onClick={() => onClose(false)} />
      <div className="relative z-10 w-full max-w-[540px] bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-zinc-100">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ir para uma feira ou ecrã…"
            className="flex-1 text-[13.5px] outline-none placeholder:text-zinc-400"
          />
          <kbd className="text-[10.5px] text-zinc-400 bg-zinc-100 px-1.5 py-0.5 rounded">ESC</kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-2 space-y-2">
          <div>
            <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
              Navegação rápida
            </div>
            <button
              type="button"
              onClick={() => {
                onNavigate('today');
                onClose(false);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-zinc-100 text-[12.5px] text-zinc-800 cursor-pointer"
            >
              <Zap className="w-4 h-4 text-zinc-400" />
              <span className="flex-1 text-left">Hoje</span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-300" />
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigate('fairs');
                onClose(false);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-zinc-100 text-[12.5px] text-zinc-800 cursor-pointer"
            >
              <Globe className="w-4 h-4 text-zinc-400" />
              <span className="flex-1 text-left">Todas as Feiras</span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-300" />
            </button>
          </div>

          {matchedFairs.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                Feiras
              </div>
              {matchedFairs.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    onOpenFair(f.id);
                    onClose(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-zinc-100 text-[12.5px] cursor-pointer"
                >
                  <Avatar name={f.name} shape="rounded" />
                  <div className="flex-1 text-left min-w-0">
                    <div className="font-medium text-zinc-900 truncate">{f.name}</div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {[f.city, f.country].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-zinc-300" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
