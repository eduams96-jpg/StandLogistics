import { useEffect, useState, useMemo } from 'react';
import { Truck, Search, ChevronRight } from 'lucide-react';
import { api, fmtDate } from '../lib/api.js';
import { Badge } from '../components/Badge.jsx';
import { Avatar } from '../components/Avatar.jsx';

export function FleetPage({ onOpenFair }) {
  const [trucks, setTrucks] = useState([]);
  const [fairs, setFairs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([api('/records/truck'), api('/records/fair?archived=all')])
      .then(([tRes, fRes]) => {
        if (!alive) return;
        setTrucks(tRes.items || []);
        setFairs(fRes.items || []);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const fairMap = useMemo(() => new Map(fairs.map((f) => [f.id, f])), [fairs]);

  const filtered = useMemo(() => {
    if (!q) return trucks;
    const ql = q.toLowerCase();
    return trucks.filter((t) => {
      const f = fairMap.get(t.fairId);
      return `${t.carrier || t.supplierName || ''} ${t.plate || ''} ${t.direction || ''} ${f?.name || ''}`
        .toLowerCase()
        .includes(ql);
    });
  }, [trucks, fairMap, q]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-5 py-2.5 border-b border-zinc-100 flex items-center justify-between gap-3">
        <div className="text-[12.5px] text-zinc-500">
          <b className="text-zinc-900 tabular-nums">{filtered.length}</b> transportes / camiões
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filtrar transportadora, matrícula, feira…"
            className="pl-8 pr-3 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[12px] focus:bg-white focus:border-zinc-400 outline-none w-64"
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="p-8 text-zinc-400 text-[12.5px]">A carregar transportes…</div>
        ) : !filtered.length ? (
          <div className="p-12 text-center text-zinc-500 text-[13px]">Sem transportes registados.</div>
        ) : (
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-zinc-50/95 border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
              <tr>
                <th className="py-2 pl-5 pr-3">Transportadora</th>
                <th className="py-2 px-3">Sentido</th>
                <th className="py-2 px-3">Feira</th>
                <th className="py-2 px-3">Matrícula</th>
                <th className="py-2 px-3">Carga → Descarga</th>
                <th className="py-2 px-3">Estado</th>
                <th className="py-2 pl-3 pr-5 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.map((t) => {
                const fair = fairMap.get(t.fairId);
                return (
                  <tr
                    key={t.id}
                    onClick={() => t.fairId && onOpenFair(t.fairId)}
                    className="hover:bg-zinc-50/90 cursor-pointer group"
                  >
                    <td className="py-2.5 pl-5 pr-3 font-medium text-zinc-900">
                      <span className="inline-flex items-center gap-2">
                        <Truck className="w-3.5 h-3.5 text-zinc-400" />
                        {t.carrier || t.supplierName || '—'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge tone={t.leg === 'volta' || t.direction === 'Volta' ? 'info' : 'muted'}>
                        {t.direction || (t.leg === 'volta' ? 'Volta' : 'Ida')}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3">
                      {fair ? (
                        <div className="flex items-center gap-2">
                          <Avatar name={fair.name} shape="square" />
                          <span>{fair.name}</span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-600 tabular-nums">{t.plate || '—'}</td>
                    <td className="py-2.5 px-3 text-zinc-600 tabular-nums">
                      {fmtDate(t.loadingDate)} → {fmtDate(t.arrivalDate)}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge tone={t.status === 'Confirmado' || t.status === 'Entregue' ? 'ok' : 'warn'}>
                        {t.status || 'Em cotação'}
                      </Badge>
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right">
                      <ChevronRight className="w-4 h-4 text-zinc-300 group-hover:text-zinc-700 inline" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
