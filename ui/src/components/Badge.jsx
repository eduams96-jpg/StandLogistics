const STYLES = {
  ok: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  warn: 'bg-amber-50 text-amber-800 border-amber-200/70',
  bad: 'bg-red-50 text-red-700 border-red-200/70',
  info: 'bg-blue-50 text-blue-700 border-blue-200/70',
  muted: 'bg-zinc-100 text-zinc-600 border-zinc-200/70',
};

export function Badge({ tone = 'muted', children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11.5px] font-medium whitespace-nowrap ${STYLES[tone] || STYLES.muted} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusDot({ tone = 'muted' }) {
  const colors = {
    ok: 'bg-emerald-500',
    warn: 'bg-amber-500',
    bad: 'bg-red-500',
    info: 'bg-blue-500',
    muted: 'bg-zinc-400',
  };
  return <span className={`inline-block w-2 h-2 rounded-full shrink-0 ${colors[tone] || colors.muted}`} />;
}
