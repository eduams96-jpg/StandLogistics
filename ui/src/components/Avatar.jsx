const PALETTE = [
  'bg-blue-50 text-blue-700 ring-blue-200/70',
  'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
  'bg-amber-50 text-amber-800 ring-amber-200/70',
  'bg-violet-50 text-violet-700 ring-violet-200/70',
  'bg-rose-50 text-rose-700 ring-rose-200/70',
  'bg-cyan-50 text-cyan-700 ring-cyan-200/70',
];

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({ name, size = 'sm', shape = 'circle' }) {
  const tone = PALETTE[hash(String(name || '')) % PALETTE.length];
  const dims = size === 'md' ? 'w-8 h-8 text-[11.5px]' : 'w-6 h-6 text-[10px]';
  const radius = shape === 'rounded' ? 'rounded-md' : 'rounded-full';
  return (
    <span
      className={`inline-grid place-items-center font-semibold ring-1 ring-inset shrink-0 select-none ${dims} ${radius} ${tone}`}
    >
      {initials(name)}
    </span>
  );
}
