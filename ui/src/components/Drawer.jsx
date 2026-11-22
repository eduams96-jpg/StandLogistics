import { useEffect } from 'react';
import { X } from 'lucide-react';

export function Drawer({ open, title, subtitle, onClose, children, footer }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-zinc-950/20 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-[480px] h-full bg-white border-l border-zinc-200 shadow-2xl flex flex-col">
        <div className="h-12 px-5 border-b border-zinc-100 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold text-zinc-900 truncate">{title}</h3>
            {subtitle && <p className="text-[11.5px] text-zinc-500 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="w-7 h-7 rounded-md grid place-items-center text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && (
          <div className="px-5 py-3 border-t border-zinc-100 bg-zinc-50/70 flex items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}
