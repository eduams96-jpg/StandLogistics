import { useEffect, useState } from 'react';
import { ChevronRight, CheckCircle2 } from 'lucide-react';
import { api, fmtDate } from '../lib/api.js';
import { Badge, StatusDot } from '../components/Badge.jsx';

export function TodayPage({ onOpenFair }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api('/operations/today?limit=50&days=7')
      .then((res) => alive && setData(res))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  if (loading) return <div className="p-8 text-zinc-400 text-[12.5px]">A carregar Hoje…</div>;
  const fairs = data?.command?.fairs || [];
  const queue = data?.command?.queue || [];
  const agenda = data?.agenda || [];

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* Main dense list */}
      <div className="flex-1 min-w-0 overflow-y-auto border-r border-zinc-100">
        <div className="px-6 py-3 bg-zinc-50/50 border-b border-zinc-100 flex items-center justify-between">
          <span className="text-[13px] font-semibold text-zinc-900">Fazer agora</span>
          <span className="text-[11.5px] text-zinc-500">{queue.length} ações abertas</span>
        </div>
        {!queue.length ? (
          <div className="px-6 py-8 text-[12.5px] text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> Sem urgências automáticas neste momento.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {queue.map((q) => (
              <div
                key={q.id}
                onClick={() => q.fairId && onOpenFair(q.fairId)}
                className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-zinc-50 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <StatusDot tone={q.severity === 'critical' ? 'bad' : 'warn'} />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-zinc-900 truncate">{q.title}</div>
                    <div className="text-[11.5px] text-zinc-500 truncate">{q.meta || q.fairName}</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-zinc-300 shrink-0" />
              </div>
            ))}
          </div>
        )}

        <div className="px-6 py-3 bg-zinc-50/50 border-y border-zinc-100 flex items-center justify-between">
          <span className="text-[13px] font-semibold text-zinc-900">Feiras ativas</span>
          <span className="text-[11.5px] text-zinc-500">{fairs.length} feiras</span>
        </div>
        <div className="divide-y divide-zinc-100">
          {fairs.map((f) => (
            <div
              key={f.fairId}
              onClick={() => onOpenFair(f.fairId)}
              className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-zinc-50 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <StatusDot tone={f.readiness === 'critical' ? 'bad' : f.readiness === 'ready' ? 'ok' : 'warn'} />
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-zinc-900 truncate">{f.name}</div>
                  <div className="text-[11.5px] text-zinc-500">
                    {f.days == null ? 'Sem data' : f.days < 0 ? 'Em curso' : `Começa em ${f.days} dias`} ·{' '}
                    {f.openPoints || 0} pontos
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Badge tone={f.readiness === 'ready' ? 'ok' : 'warn'}>{f.score}%</Badge>
                <ChevronRight className="w-4 h-4 text-zinc-300" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right compact Agenda */}
      <aside className="w-[300px] shrink-0 bg-[#fafafa] overflow-y-auto">
        <div className="px-5 py-3 border-b border-zinc-200/70 text-[12px] font-semibold text-zinc-700">
          Agenda · 7 dias
        </div>
        {!agenda.length ? (
          <div className="p-5 text-[12px] text-zinc-400">Sem movimentos nos próximos 7 dias.</div>
        ) : (
          <div className="divide-y divide-zinc-200/60">
            {agenda.slice(0, 12).map((e, i) => (
              <div key={i} className="px-5 py-2.5 text-[12px]">
                <div className="text-[11px] text-zinc-400 tabular-nums">{fmtDate(e.date)}</div>
                <div className="font-medium text-zinc-900">{e.title}</div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
