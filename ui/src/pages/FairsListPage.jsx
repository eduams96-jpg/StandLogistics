import { useEffect, useState, useMemo, useCallback } from 'react';
import { Plus, Search, ChevronRight } from 'lucide-react';
import { api, fmtDate } from '../lib/api.js';
import { Badge } from '../components/Badge.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { Drawer } from '../components/Drawer.jsx';
import { Field, Input, Select, DrawerActions } from '../components/FormFields.jsx';

const FAIR_STATES = ['Planeada', 'Em preparação', 'Em curso', 'Concluída', 'Cancelada'];

export function FairsListPage({ onOpenFair }) {
  const [fairs, setFairs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('active');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    api('/records/fair?archived=all')
      .then((res) => setFairs(res.items || []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreateFair(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(fd.entries());
    setSaving(true);
    try {
      const res = await api('/records/fair', { method: 'POST', json: body });
      setDrawerOpen(false);
      load();
      if (res?.item?.id) onOpenFair(res.item.id);
    } finally {
      setSaving(false);
    }
  }

  const filtered = useMemo(() => {
    const done = ['Concluída', 'Concluído', 'Fechada', 'Cancelada'];
    return fairs
      .filter((f) => {
        const active = !f.archived && !f.isClosed && !done.includes(f.state);
        if (tab === 'active' && !active) return false;
        if (tab === 'closed' && active) return false;
        if (q) {
          const hay = `${f.name || ''} ${f.city || ''} ${f.country || ''} ${f.venue || ''}`.toLowerCase();
          if (!hay.includes(q.toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) =>
        String(b.eventStart || b.buildStart || '').localeCompare(String(a.eventStart || a.buildStart || '')),
      );
  }, [fairs, q, tab]);

  const stateTone = (s) => {
    if (s === 'Em curso') return 'ok';
    if (s === 'Em preparação') return 'info';
    if (s === 'Concluída' || s === 'Fechada') return 'muted';
    return 'warn';
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Sub-toolbar */}
      <div className="px-5 py-2.5 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-[12.5px]">
          {[
            ['active', 'Ativas'],
            ['all', 'Todas'],
            ['closed', 'Concluídas / Arquivo'],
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

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filtrar feiras…"
              className="pl-8 pr-3 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[12px] focus:bg-white focus:border-zinc-400 outline-none w-56"
            />
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 text-white text-[12px] font-medium hover:bg-zinc-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova Feira
          </button>
        </div>
      </div>

      {/* Full-bleed Twenty CRM spreadsheet table */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="p-8 text-zinc-400 text-[12.5px]">A carregar feiras…</div>
        ) : !filtered.length ? (
          <div className="p-12 text-center text-zinc-500 text-[13px]">Nenhuma feira encontrada.</div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-zinc-50/95 backdrop-blur-xs border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
              <tr>
                <th className="py-2 pl-5 pr-3">Feira</th>
                <th className="py-2 px-3">Local</th>
                <th className="py-2 px-3">Operação</th>
                <th className="py-2 px-3">Evento</th>
                <th className="py-2 px-3">Estado</th>
                <th className="py-2 pl-3 pr-5 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-[12.5px]">
              {filtered.map((f) => {
                const start = f.anticipationStart || f.buildStart || f.eventStart;
                const end = f.dismantleEnd || f.dismantleStart || f.eventEnd || f.eventStart;
                return (
                  <tr
                    key={f.id}
                    onClick={() => onOpenFair(f.id)}
                    className="hover:bg-zinc-50/90 transition-colors cursor-pointer group"
                  >
                    <td className="py-2.5 pl-5 pr-3 font-medium text-zinc-900">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={f.name} shape="square" />
                        <span>{f.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-zinc-600">
                      {[f.city, f.country].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-600 tabular-nums">
                      {fmtDate(start)} → {fmtDate(end)}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-600 tabular-nums">
                      {fmtDate(f.eventStart)} → {fmtDate(f.eventEnd)}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge tone={stateTone(f.state)}>{f.state || '—'}</Badge>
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

      <Drawer
        open={drawerOpen}
        title="Nova Feira"
        subtitle="Criar feira e abrir ficha operacional"
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleCreateFair} className="space-y-3">
          <Field label="Nome da Feira" required>
            <Input name="name" required placeholder="Ex: Exporiva 2026" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cidade">
              <Input name="city" placeholder="Ex: Riva del Garda" />
            </Field>
            <Field label="País">
              <Input name="country" placeholder="Ex: Itália" />
            </Field>
          </div>
          <Field label="Recinto / Local">
            <Input name="venue" placeholder="Ex: Quartiere Fieristico" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Estado">
              <Select name="state" defaultValue="Planeada">
                {FAIR_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Responsável">
              <Input name="responsible" placeholder="Ex: Ricardo Silva" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Field label="Início Montagem">
              <Input type="date" name="buildStart" />
            </Field>
            <Field label="Fim Montagem">
              <Input type="date" name="buildEnd" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início Evento">
              <Input type="date" name="eventStart" />
            </Field>
            <Field label="Fim Evento">
              <Input type="date" name="eventEnd" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início Desmontagem">
              <Input type="date" name="dismantleStart" />
            </Field>
            <Field label="Fim Desmontagem">
              <Input type="date" name="dismantleEnd" />
            </Field>
          </div>
          <DrawerActions onCancel={() => setDrawerOpen(false)} saving={saving} submitLabel="Criar Feira" />
        </form>
      </Drawer>
    </div>
  );
}
