import { useEffect, useState, useMemo } from 'react';
import { Bell, CheckCircle2, ChevronRight, Search } from 'lucide-react';
import { api, fmtDate } from '../lib/api.js';
import { Badge, StatusDot } from '../components/Badge.jsx';
import { Avatar } from '../components/Avatar.jsx';

export function AlertsPage({ onOpenFair }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [severity, setSeverity] = useState('all');

  useEffect(() => {
    let alive = true;
    api('/operations/today?limit=150&days=30')
      .then((res) => alive && setData(res))
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const items = useMemo(() => {
    const queue = data?.command?.queue || [];
    return queue.filter((a) => {
      if (severity === 'critico' && a.severity !== 'critical') return false;
      if (q) {
        const hay = `${a.fairName || ''} ${a.title || a.texto || ''} ${a.area || ''}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });
  }, [data, q, severity]);

  if (error) return <div role="alert" className="p-8 text-sm text-red-700">{error}</div>;
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-5 py-2.5 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-[12.5px]">
          {[
            ['all', 'Todos os alertas'],
            ['critico', 'Críticos'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSeverity(k)}
              className={`pb-2.5 -mb-2.5 border-b-2 transition-colors cursor-pointer ${
                severity === k
                  ? 'border-zinc-900 text-zinc-900 font-medium'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filtrar alertas…"
            className="pl-8 pr-3 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[12px] focus:bg-white focus:border-zinc-400 outline-none w-56"
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="p-8 text-zinc-400 text-[12.5px]">A carregar alertas…</div>
        ) : !items.length ? (
          <div className="p-14 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" strokeWidth={1.75} />
            <div className="text-[13.5px] font-medium text-zinc-800">Sem alertas pendentes</div>
            <div className="text-[12px] text-zinc-400">Todas as operações monitorizadas estão em dia.</div>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {items.map((a, idx) => {
              const sev = a.severity || a.gravidade || 'atencao';
              const tone = sev === 'critical' ? 'bad' : ['high', 'medium'].includes(sev) ? 'warn' : 'info';
              return (
                <div
                  key={a.id || idx}
                  onClick={() => a.fairId && onOpenFair(a.fairId)}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-zinc-50/90 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <StatusDot tone={tone} />
                    <Avatar name={a.fairName || 'F'} shape="square" />
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-zinc-900 truncate">
                        {a.title || a.texto || a.message}
                      </div>
                      <div className="text-[11.5px] text-zinc-500 flex items-center gap-2 mt-0.5">
                        <span>{a.fairName || 'Feira'}</span>
                        {a.area && (
                          <>
                            <span className="text-zinc-300">·</span>
                            <span className="uppercase text-[10.5px] tracking-wide">{a.area}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {(a.dueDate || a.prazo) && (
                      <span className="text-[11.5px] text-zinc-500 tabular-nums">
                        {fmtDate(a.dueDate || a.prazo)}
                      </span>
                    )}
                    <Badge tone={tone}>{sev === 'critical' ? 'Crítico' : 'Atenção'}</Badge>
                    <ChevronRight className="w-4 h-4 text-zinc-300 group-hover:text-zinc-700" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
