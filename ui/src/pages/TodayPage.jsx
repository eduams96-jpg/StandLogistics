import { useEffect, useState } from 'react';
import { ChevronRight, CheckCircle2, Calendar } from 'lucide-react';
import { api, fmtDate } from '../lib/api.js';
import { Badge, StatusDot } from '../components/Badge.jsx';
import { Avatar } from '../components/Avatar.jsx';

export function TodayPage({ user, onOpenFair }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api('/operations/today?limit=50&days=7')
      .then((res) => alive && setData(res))
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  if (error) return <div role="alert" className="p-8 text-sm text-red-700">{error}</div>;
  if (loading) return <div className="p-8 text-zinc-400 text-[12.5px]">A carregar Hoje…</div>;
  const fairs = data?.command?.fairs || [];
  const queue = data?.command?.queue || [];
  const agenda = data?.agenda || [];
  const todayLabel = new Date().toLocaleDateString('pt-PT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      <div className="flex-1 min-w-0 overflow-y-auto border-r border-zinc-100">
        {/* Greeting + 3-metric strip */}
        <div className="px-6 py-5 border-b border-zinc-100">
          <h1 className="text-[18px] font-semibold tracking-tight text-zinc-950">
            Olá, {(user?.displayName || 'Equipa').split(' ')[0]}
          </h1>
          <p className="text-[12.5px] text-zinc-500 mt-0.5">
            {todayLabel.charAt(0).toUpperCase() + todayLabel.slice(1)}
          </p>

          <div className="mt-4 grid grid-cols-3 border border-zinc-200/80 rounded-lg divide-x divide-zinc-200/80 bg-zinc-50/40">
            <div className="px-4 py-2.5">
              <div className="text-[11px] text-zinc-500">Feiras ativas</div>
              <div className="text-[17px] font-semibold tabular-nums text-zinc-950">{fairs.length}</div>
            </div>
            <div className="px-4 py-2.5">
              <div className="text-[11px] text-zinc-500">Ações urgentes</div>
              <div className="text-[17px] font-semibold tabular-nums text-zinc-950">{queue.length}</div>
            </div>
            <div className="px-4 py-2.5">
              <div className="text-[11px] text-zinc-500">Próximos 7 dias</div>
              <div className="text-[17px] font-semibold tabular-nums text-zinc-950">{agenda.length}</div>
            </div>
          </div>
        </div>

        <div className="px-6 py-2.5 bg-zinc-50/60 border-b border-zinc-100 flex items-center justify-between">
          <span className="text-[12.5px] font-semibold text-zinc-900">Fazer agora</span>
          <span className="text-[11.5px] text-zinc-500">{queue.length} abertas</span>
        </div>
        {!queue.length ? (
          <div className="px-6 py-6 text-[12.5px] text-emerald-700 flex items-center gap-2">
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

        <div className="px-6 py-2.5 bg-zinc-50/60 border-y border-zinc-100 flex items-center justify-between">
          <span className="text-[12.5px] font-semibold text-zinc-900">Feiras ativas</span>
          <span className="text-[11.5px] text-zinc-500">{fairs.length} feiras</span>
        </div>
        <div className="divide-y divide-zinc-100">
          {fairs.map((f) => (
            <div
              key={f.fairId}
              onClick={() => onOpenFair(f.fairId)}
              className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-zinc-50 cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={f.name} size="md" shape="rounded" />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-zinc-900 truncate">{f.name}</div>
                  <div className="text-[11.5px] text-zinc-500">
                    {f.days == null ? 'Sem data' : f.days < 0 ? 'Em curso' : `Começa em ${f.days} dias`} ·{' '}
                    {f.openPoints || 0} pontos abertos
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <div className="w-24 hidden sm:block">
                  <div className="h-1.5 rounded-full bg-zinc-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${f.readiness === 'ready' ? 'bg-emerald-500' : 'bg-amber-500'}`}
                      style={{ width: `${f.score || 0}%` }}
                    />
                  </div>
                </div>
                <Badge tone={f.readiness === 'ready' ? 'ok' : 'warn'}>{f.score}%</Badge>
                <ChevronRight className="w-4 h-4 text-zinc-300 group-hover:text-zinc-800" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right compact Agenda */}
      <aside className="w-[300px] shrink-0 bg-[#fafafa] overflow-y-auto">
        <div className="px-5 py-3.5 border-b border-zinc-200/70 flex items-center gap-2 text-[12px] font-semibold text-zinc-700">
          <Calendar className="w-3.5 h-3.5 text-zinc-400" />
          Agenda · 7 dias
        </div>
        {!agenda.length ? (
          <div className="p-5 text-[12px] text-zinc-400">Sem movimentos nos próximos 7 dias.</div>
        ) : (
          <div className="divide-y divide-zinc-200/60">
            {agenda.slice(0, 12).map((e, i) => (
              <div key={i} className="px-5 py-3 text-[12px] hover:bg-white/70">
                <div className="text-[11px] text-zinc-400 tabular-nums">{fmtDate(e.date)}</div>
                <div className="font-medium text-zinc-900 mt-0.5">{e.title}</div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
