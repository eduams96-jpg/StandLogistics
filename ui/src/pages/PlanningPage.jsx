import { useEffect, useState, useMemo } from 'react';
import { Calendar, ChevronRight, AlertTriangle, Users, Truck } from 'lucide-react';
import { api, dateOnly, fmtDate } from '../lib/api.js';
import { detectConflicts } from '../lib/conflicts.js';
import { Avatar } from '../components/Avatar.jsx';
import { Badge } from '../components/Badge.jsx';

function toMs(d) {
  if (!d) return null;
  const s = dateOnly(d);
  if (!s) return null;
  return new Date(`${s}T00:00:00Z`).getTime();
}

export function PlanningPage({ onOpenFair }) {
  const [fairs, setFairs] = useState([]);
  const [team, setTeam] = useState([]);
  const [trucks, setTrucks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([
      api('/records/fair'),
      api('/records/fair_team'),
      api('/records/truck'),
    ])
      .then(([fRes, tmRes, trRes]) => {
        if (!alive) return;
        setFairs(fRes.items || []);
        setTeam(tmRes.items || []);
        setTrucks(trRes.items || []);
      })
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const conflicts = useMemo(() => detectConflicts({ fairs, team, trucks }), [fairs, team, trucks]);

  const rows = useMemo(() => {
    return fairs
      .map((f) => {
        const bStart = toMs(f.buildStart);
        const eStart = toMs(f.eventStart);
        const eEnd = toMs(f.eventEnd || f.eventStart);
        const dEnd = toMs(f.dismantleEnd || f.dismantleStart || f.eventEnd || f.eventStart);
        const min = bStart || eStart;
        const max = dEnd || eEnd || min;
        return { fair: f, bStart, eStart, eEnd, dEnd, min, max };
      })
      .filter((r) => r.min && r.max)
      .sort((a, b) => a.min - b.min);
  }, [fairs]);

  const { rangeStart, totalSpan, months } = useMemo(() => {
    if (!rows.length) return { rangeStart: 0, totalSpan: 1, months: [] };
    const pad = 7 * 86400000;
    const min = Math.min(...rows.map((r) => r.min)) - pad;
    const max = Math.max(...rows.map((r) => r.max)) + pad * 2;
    const span = Math.max(max - min, 30 * 86400000);
    const ms = [];
    const cur = new Date(min);
    cur.setUTCDate(1);
    while (cur.getTime() < min + span) {
      const leftPct = Math.max(0, ((cur.getTime() - min) / span) * 100);
      ms.push({
        label: cur.toLocaleDateString('pt-PT', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
        leftPct,
      });
      cur.setUTCMonth(cur.getUTCMonth() + 1);
    }
    return { rangeStart: min, totalSpan: span, months: ms };
  }, [rows]);

  if (error) return <div role="alert" className="p-8 text-sm text-red-700">Planeamento indisponível. {error}</div>;
  const pct = (ms) => Math.max(0, Math.min(100, ((ms - rangeStart) / totalSpan) * 100));

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Legend toolbar */}
      <div className="px-5 py-2.5 border-b border-zinc-100 flex items-center justify-between gap-4 text-[12px]">
        <div className="flex items-center gap-3 text-zinc-500">
          <span>
            <b className="text-zinc-900 tabular-nums">{rows.length}</b> feiras calendarizadas
          </span>
          {conflicts.length > 0 && (
            <Badge tone="bad">
              {conflicts.length} conflito{conflicts.length > 1 ? 's' : ''} de datas
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-4 text-[11.5px] text-zinc-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 rounded-xs bg-amber-400" /> Montagem
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 rounded-xs bg-zinc-900" /> Evento
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 rounded-xs bg-sky-400" /> Desmontagem
          </span>
        </div>
      </div>

      {/* Conflict Radar Banner */}
      {conflicts.length > 0 && (
        <div className="px-5 py-3 bg-red-50/70 border-b border-red-200/70 space-y-1.5">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-red-800">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            Radar de Conflitos & Sobreposições ({conflicts.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {conflicts.map((c, idx) => (
              <div
                key={idx}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-red-200/80 text-[11.5px] text-zinc-800"
              >
                {c.kind === 'worker' ? (
                  <Users className="w-3.5 h-3.5 text-red-500" />
                ) : (
                  <Truck className="w-3.5 h-3.5 text-red-500" />
                )}
                <b>{c.label}</b>
                <span className="text-zinc-400">em</span>
                <button
                  type="button"
                  onClick={() => onOpenFair(c.fairA.id)}
                  className="underline hover:text-zinc-950 cursor-pointer"
                >
                  {c.fairA.name}
                </button>
                <span className="text-zinc-400">&</span>
                <button
                  type="button"
                  onClick={() => onOpenFair(c.fairB.id)}
                  className="underline hover:text-zinc-950 cursor-pointer"
                >
                  {c.fairB.name}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="p-8 text-zinc-400 text-[12.5px]">A carregar planeamento…</div>
        ) : !rows.length ? (
          <div className="p-14 text-center space-y-2">
            <Calendar className="w-8 h-8 text-zinc-300 mx-auto" strokeWidth={1.5} />
            <div className="text-[13px] text-zinc-500">Sem feiras com datas definidas para mostrar na linha temporal.</div>
          </div>
        ) : (
          <div className="min-w-[820px]">
            {/* Timeline header */}
            <div className="grid grid-cols-[260px_1fr] border-b border-zinc-200/80 bg-zinc-50/90 sticky top-0 z-10 text-[11px] font-medium text-zinc-500">
              <div className="py-2 px-5 border-r border-zinc-200/70">Feira</div>
              <div className="relative h-8">
                {months.map((m, i) => (
                  <div
                    key={i}
                    style={{ left: `${m.leftPct}%` }}
                    className="absolute top-0 bottom-0 border-l border-zinc-200/70 pl-1.5 flex items-center capitalize"
                  >
                    {m.label}
                  </div>
                ))}
              </div>
            </div>

            {/* Rows */}
            <div className="divide-y divide-zinc-100">
              {rows.map(({ fair, bStart, eStart, eEnd, dEnd, min, max }) => {
                const left = pct(min);
                const width = Math.max(1.5, pct(max + 86400000) - left);
                const evLeft = eStart ? pct(eStart) : left;
                const evWidth = eStart && eEnd ? Math.max(1.2, pct(eEnd + 86400000) - evLeft) : 0;
                const dLeft = eEnd && dEnd && dEnd > eEnd ? pct(eEnd + 86400000) : null;
                const dWidth = dLeft !== null ? Math.max(0.8, pct(dEnd + 86400000) - dLeft) : 0;

                return (
                  <div
                    key={fair.id}
                    onClick={() => onOpenFair(fair.id)}
                    className="grid grid-cols-[260px_1fr] hover:bg-zinc-50/90 transition-colors cursor-pointer group"
                  >
                    <div className="py-3 px-5 border-r border-zinc-100 flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={fair.name} shape="square" />
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium text-zinc-900 truncate">{fair.name}</div>
                          <div className="text-[11px] text-zinc-500 tabular-nums">
                            {fmtDate(fair.buildStart || fair.eventStart)} → {fmtDate(fair.dismantleEnd || fair.eventEnd)}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-zinc-300 group-hover:text-zinc-700 shrink-0" />
                    </div>
                    <div className="relative py-3">
                      {months.map((m, i) => (
                        <div
                          key={i}
                          style={{ left: `${m.leftPct}%` }}
                          className="absolute top-0 bottom-0 border-l border-zinc-100"
                        />
                      ))}
                      {/* Full operation span (build background) */}
                      <div
                        style={{ left: `${left}%`, width: `${width}%` }}
                        className="absolute top-1/2 -translate-y-1/2 h-5 rounded bg-amber-300/90"
                        title={`Operação: ${fmtDate(fair.buildStart)} → ${fmtDate(fair.dismantleEnd)}`}
                      />
                      {/* Event bar */}
                      {evWidth > 0 && (
                        <div
                          style={{ left: `${evLeft}%`, width: `${evWidth}%` }}
                          className="absolute top-1/2 -translate-y-1/2 h-5 rounded-xs bg-zinc-900"
                          title={`Evento: ${fmtDate(fair.eventStart)} → ${fmtDate(fair.eventEnd)}`}
                        />
                      )}
                      {/* Dismantle bar */}
                      {dWidth > 0 && (
                        <div
                          style={{ left: `${dLeft}%`, width: `${dWidth}%` }}
                          className="absolute top-1/2 -translate-y-1/2 h-5 rounded-r bg-sky-400"
                          title={`Desmontagem até ${fmtDate(fair.dismantleEnd)}`}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
