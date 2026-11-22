export function Field({ label, required, children, hint }) {
  return (
    <label className="block">
      <span className="text-[12px] text-zinc-600 font-medium">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </span>
      <div className="mt-1">{children}</div>
      {hint && <p className="text-[11px] text-zinc-400 mt-1">{hint}</p>}
    </label>
  );
}

const inputCls =
  'w-full border border-zinc-200 rounded-md px-3 py-1.5 text-[12.5px] text-zinc-900 bg-white outline-none focus:border-zinc-500 transition-colors';

export function Input({ className = '', ...props }) {
  return <input className={`${inputCls} ${className}`} {...props} />;
}

export function Select({ className = '', children, ...props }) {
  return (
    <select className={`${inputCls} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className = '', rows = 3, ...props }) {
  return <textarea rows={rows} className={`${inputCls} ${className}`} {...props} />;
}

export function DrawerActions({ onCancel, saving, submitLabel = 'Guardar' }) {
  return (
    <div className="pt-4 mt-4 border-t border-zinc-100 flex justify-end gap-2">
      <button
        type="button"
        onClick={onCancel}
        className="px-3 py-1.5 rounded-md border border-zinc-200 text-[12.5px] text-zinc-700 hover:bg-zinc-50 cursor-pointer"
      >
        Cancelar
      </button>
      <button
        type="submit"
        disabled={saving}
        className="px-3.5 py-1.5 rounded-md bg-zinc-900 text-white text-[12.5px] font-medium hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
      >
        {saving ? 'A guardar…' : submitLabel}
      </button>
    </div>
  );
}
