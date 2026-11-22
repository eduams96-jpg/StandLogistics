import { useEffect, useState, useMemo } from 'react';
import { Plane, BedDouble, Search, ChevronRight } from 'lucide-react';
import { api, fmtDate } from '../lib/api.js';
import { Badge } from '../components/Badge.jsx';
import { Avatar } from '../components/Avatar.jsx';

export function TravelPage({ onOpenFair }) {
  const [travels, setTravels] = useState([]);
  const [stays, setStays] = useState([]);
  const [fairs, setFairs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('travels');
  const [q, setQ] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([api('/records/travel'), api('/records/accommodation'), api('/records/fair?archived=all')])
      .then(([tRes, aRes, fRes]) => {
        if (!alive) return;
        setTravels(tRes.items || []);
        setStays(aRes.items || []);
        setFairs(fRes.items || []);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const fairMap = useMemo(() => new Map(fairs.map((f) => [f.id, f])), [fairs]);

  const filteredTravels = useMemo(() => {
    if (!q) return travels;
    const ql = q.toLowerCase();
    return travels.filter((t) => {
      const f = fairMap.get(t.fairId);
      return `${t.type || ''} ${t.origin || ''} ${t.destination || ''} ${t.personName || ''} ${t.bookingRef || ''} ${f?.name || ''}`
        .toLowerCase()
        .includes(ql);
    });
  }, [travels, fairMap, q]);

  const filteredStays = useMemo(() => {
    if (!q) return stays;
    const ql = q.toLowerCase();
    return stays.filter((s) => {
      const f = fairMap.get(s.fairId);
      return `${s.name || s.hotel || ''} ${f?.name || ''}`.toLowerCase().includes(ql);
    });
  }, [stays, fairMap, q]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-5 py-2.5 border-b border-zinc-100 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-[12.5px]">
          {[
            ['travels', `Viagens (${travels.length})`],
            ['stays', `Alojamento (${stays.length})`],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`pb-2.5 -mb-2.5 border-b-2 transition-colors cursor-pointer ${
                tab === k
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
            placeholder="Filtrar rota, hotel, feira…"
            className="pl-8 pr-3 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[12px] focus:bg-white focus:border-zinc-400 outline-none w-56"
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="p-8 text-zinc-400 text-[12.5px]">A carregar viagens…</div>
        ) : tab === 'travels' ? (
          !filteredTravels.length ? (
            <div className="p-12 text-center text-zinc-500 text-[13px]">Sem viagens registadas.</div>
          ) : (
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead className="sticky top-0 bg-zinc-50/95 border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
                <tr>
                  <th className="py-2 pl-5 pr-3">Viagem / Rota</th>
                  <th className="py-2 px-3">Feira</th>
                  <th className="py-2 px-3">Data</th>
                  <th className="py-2 px-3">Ref.</th>
                  <th className="py-2 px-3">Estado</th>
                  <th className="py-2 pl-3 pr-5 w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredTravels.map((t) => {
                  const fair = fairMap.get(t.fairId);
                  return (
                    <tr
                      key={t.id}
                      onClick={() => t.fairId && onOpenFair(t.fairId)}
                      className="hover:bg-zinc-50/90 cursor-pointer group"
                    >
                      <td className="py-2.5 pl-5 pr-3 font-medium text-zinc-900">
                        <span className="inline-flex items-center gap-2">
                          <Plane className="w-3.5 h-3.5 text-zinc-400" />
                          {t.type || 'Viagem'} · {[t.origin, t.destination].filter(Boolean).join(' → ') || '—'}
                        </span>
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
                      <td className="py-2.5 px-3 text-zinc-600 tabular-nums">{fmtDate(t.departureDate || t.date)}</td>
                      <td className="py-2.5 px-3 text-zinc-500 tabular-nums">{t.bookingRef || '—'}</td>
                      <td className="py-2.5 px-3">
                        <Badge tone={t.status === 'Confirmado' || t.status === 'Emitido' ? 'ok' : 'warn'}>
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
          )
        ) : !filteredStays.length ? (
          <div className="p-12 text-center text-zinc-500 text-[13px]">Sem alojamentos registados.</div>
        ) : (
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-zinc-50/95 border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
              <tr>
                <th className="py-2 pl-5 pr-3">Hotel / Alojamento</th>
                <th className="py-2 px-3">Feira</th>
                <th className="py-2 px-3">Datas</th>
                <th className="py-2 px-3">Estado</th>
                <th className="py-2 pl-3 pr-5 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredStays.map((s) => {
                const fair = fairMap.get(s.fairId);
                return (
                  <tr
                    key={s.id}
                    onClick={() => s.fairId && onOpenFair(s.fairId)}
                    className="hover:bg-zinc-50/90 cursor-pointer group"
                  >
                    <td className="py-2.5 pl-5 pr-3 font-medium text-zinc-900">
                      <span className="inline-flex items-center gap-2">
                        <BedDouble className="w-3.5 h-3.5 text-zinc-400" />
                        {s.name || s.hotel || 'Hotel'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">{fair?.name || '—'}</td>
                    <td className="py-2.5 px-3 text-zinc-600 tabular-nums">
                      {fmtDate(s.checkIn)} → {fmtDate(s.checkOut)}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge tone={s.status === 'Confirmado' || s.status === 'Pago' ? 'ok' : 'warn'}>
                        {s.status || 'Por reservar'}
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
