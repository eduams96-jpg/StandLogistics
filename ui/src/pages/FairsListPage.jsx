import { useEffect, useState, useMemo, useCallback } from 'react';
import { Plus, Search, ChevronRight, LayoutGrid, List, Copy, ArrowLeft, ArrowRight } from 'lucide-react';
import { api, dateOnly, fmtDate } from '../lib/api.js';
import { Badge } from '../components/Badge.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { Drawer } from '../components/Drawer.jsx';
import { Field, Input, Select, DrawerActions } from '../components/FormFields.jsx';

const FAIR_STATES = ['Planeada', 'Em preparação', 'Em curso', 'Concluída', 'Cancelada'];
const KANBAN_COLS = ['Planeada', 'Em preparação', 'Em curso', 'Concluída'];

function shiftDate(iso, days) {
  const s = dateOnly(iso);
  if (!s) return '';
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return Number.isFinite(d.getTime()) ? dateOnly(d.toISOString()) : '';
}

function suggestCloneName(name) {
  const m = String(name || '').match(/(20\d{2})/);
  if (m) return String(name).replace(m[1], String(Number(m[1]) + 1));
  return `${name || 'Feira'} (Nova Edição)`;
}

export function FairsListPage({ onOpenFair }) {
  const [fairs, setFairs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('active');
  const [view, setView] = useState('list'); // 'list' | 'kanban'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cloneSource, setCloneSource] = useState(null);
  const [cloneDays, setCloneDays] = useState(365);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    api('/records/fair?archived=all')
      .then((res) => setFairs(res.items || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreateFair(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(fd.entries());
    setError('');
    setSaving(true);
    try {
      const res = await api('/records/fair', { method: 'POST', json: body });
      setDrawerOpen(false);
      load();
      if (res?.item?.id) onOpenFair(res.item.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleMoveState(fair, nextState) {
    try {
      await api(`/records/fair/${encodeURIComponent(fair.id)}`, { method: 'PATCH', json: { state: nextState, isClosed: nextState === 'Concluída' } });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCloneFair(e) {
    e.preventDefault();
    if (!cloneSource) return;
    const fd = new FormData(e.currentTarget);
    const days = Number(fd.get('shiftDays') || 365);
    const copyProjects = fd.get('copyProjects') === 'on';
    const copyBudget = fd.get('copyBudget') === 'on';
    const copyTeam = fd.get('copyTeam') === 'on';

    setError('');
    setSaving(true);
    try {
      const created = await api('/records/fair', {
        method: 'POST',
        json: {
          name: fd.get('name'),
          copiedFromFairId: cloneSource.id,
          editionRootFairId: cloneSource.editionRootFairId || cloneSource.id,
          city: cloneSource.city || '',
          country: cloneSource.country || '',
          venue: cloneSource.venue || '',
          responsible: cloneSource.responsible || '',
          state: 'Planeada',
          buildStart: shiftDate(cloneSource.buildStart, days),
          buildEnd: shiftDate(cloneSource.buildEnd, days),
          eventStart: shiftDate(cloneSource.eventStart, days),
          eventEnd: shiftDate(cloneSource.eventEnd, days),
          dismantleStart: shiftDate(cloneSource.dismantleStart, days),
          dismantleEnd: shiftDate(cloneSource.dismantleEnd, days),
        },
      });
      const newId = created?.item?.id;
      if (newId && (copyProjects || copyBudget || copyTeam)) {
        const ws = await api(`/fairs/${encodeURIComponent(cloneSource.id)}/workspace`);
        const ops = [];
        if (copyProjects) {
          for (const p of (ws.project || []).filter((row) => !row.archived)) {
            ops.push(
              api('/records/project', {
                method: 'POST',
                json: {
                  fairId: newId,
                  name: p.projectName || p.name,
                  client: p.client || p.clientName || '',
                  hall: p.hall || '',
                  stand: p.stand || '',
                  areaM2: p.areaM2 ?? undefined,
                  status: 'Orçamentação',
                },
              }),
            );
          }
        }
        if (copyBudget) {
          for (const b of (ws.budget || []).filter((row) => !row.archived)) {
            ops.push(
              api('/records/budget', {
                method: 'POST',
                json: {
                  fairId: newId,
                  category: b.category,
                  description: b.description || '',
                  amount: Number(b.amount ?? b.planned ?? 0),
                  planned: Number(b.amount ?? b.planned ?? 0),
                },
              }),
            );
          }
        }
        if (copyTeam) {
          for (const tm of (ws.fair_team || []).filter((row) => !row.archived)) {
            ops.push(
              api('/records/fair_team', {
                method: 'POST',
                json: {
                  fairId: newId,
                  workerId: tm.workerId,
                  workerName: tm.workerName,
                  role: tm.role || '',
                  phase: tm.phase || 'Montagem',
                  badgeStatus: 'Por pedir',
                  passState: 'Por pedir',
                },
              }),
            );
          }
        }
        await Promise.all(ops);
      }
      setCloneSource(null);
      load();
      if (newId) onOpenFair(newId);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const filtered = useMemo(() => {
    const done = ['Concluída', 'Concluído', 'Fechada', 'Cancelada'];
    return fairs
      .filter((f) => {
        if (view === 'list') {
          const active = !f.archived && !f.isClosed && !done.includes(f.state);
          if (tab === 'active' && !active) return false;
          if (tab === 'closed' && active) return false;
        } else if (f.archived) {
          return false;
        }
        if (q) {
          const hay = `${f.name || ''} ${f.city || ''} ${f.country || ''} ${f.venue || ''}`.toLowerCase();
          if (!hay.includes(q.toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) =>
        String(b.eventStart || b.buildStart || '').localeCompare(String(a.eventStart || a.buildStart || '')),
      );
  }, [fairs, q, tab, view]);

  const stateTone = (s) => {
    if (s === 'Em curso') return 'ok';
    if (s === 'Em preparação') return 'info';
    if (s === 'Concluída' || s === 'Fechada') return 'muted';
    return 'warn';
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {error && <div role="alert" className="px-5 py-2 text-sm text-red-700">{error}</div>}
      {/* Sub-toolbar */}
      <div className="px-5 py-2.5 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-[12.5px]">
          {view === 'list' ? (
            [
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
            ))
          ) : (
            <span className="text-zinc-500">
              <b className="text-zinc-900 tabular-nums">{filtered.length}</b> feiras no quadro Kanban
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5">
            <button
              type="button"
              onClick={() => setView('list')}
              title="Vista Lista"
              className={`px-2 py-1 rounded text-[11.5px] flex items-center gap-1 cursor-pointer ${
                view === 'list' ? 'bg-white text-zinc-900 shadow-xs font-medium' : 'text-zinc-500 hover:text-zinc-800'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Lista
            </button>
            <button
              type="button"
              onClick={() => setView('kanban')}
              title="Vista Kanban"
              className={`px-2 py-1 rounded text-[11.5px] flex items-center gap-1 cursor-pointer ${
                view === 'kanban'
                  ? 'bg-white text-zinc-900 shadow-xs font-medium'
                  : 'text-zinc-500 hover:text-zinc-800'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Kanban
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filtrar feiras…"
              className="pl-8 pr-3 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[12px] focus:bg-white focus:border-zinc-400 outline-none w-48"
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

      {/* Main Content: List OR Kanban */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="p-8 text-zinc-400 text-[12.5px]">A carregar feiras…</div>
        ) : view === 'kanban' ? (
          <div className="p-5 grid grid-cols-4 gap-4 min-w-[920px] h-full items-start">
            {KANBAN_COLS.map((col, colIdx) => {
              const colFairs = filtered.filter((f) => (f.state || 'Planeada') === col);
              return (
                <div key={col} className="bg-zinc-50/80 border border-zinc-200/70 rounded-lg p-3 space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[12px] font-semibold text-zinc-800">{col}</span>
                    <span className="text-[11px] font-medium text-zinc-500 bg-zinc-200/70 px-1.5 rounded-full tabular-nums">
                      {colFairs.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {!colFairs.length ? (
                      <div className="py-6 text-center text-[11.5px] text-zinc-400">Sem feiras</div>
                    ) : (
                      colFairs.map((f) => (
                        <div
                          key={f.id}
                          onClick={() => onOpenFair(f.id)}
                          className="bg-white border border-zinc-200/90 rounded-lg p-3 hover:border-zinc-400 transition-colors cursor-pointer space-y-2 group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <Avatar name={f.name} shape="square" />
                              <span className="text-[12.5px] font-semibold text-zinc-900 truncate">{f.name}</span>
                            </div>
                            <button
                              type="button"
                              title="Duplicar feira (+1 ano)"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCloneDays(365);
                                setCloneSource(f);
                              }}
                              className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="text-[11.5px] text-zinc-500 truncate">
                            {[f.city, f.country].filter(Boolean).join(' · ') || 'Sem local'}
                          </div>
                          <div className="text-[11px] text-zinc-400 tabular-nums">
                            {fmtDate(f.eventStart)} → {fmtDate(f.eventEnd)}
                          </div>
                          <div className="pt-1 border-t border-zinc-100 flex items-center justify-between">
                            <button
                              type="button"
                              disabled={colIdx === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveState(f, KANBAN_COLS[colIdx - 1]);
                              }}
                              className="p-1 rounded text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 disabled:opacity-20 cursor-pointer"
                              title="Recuar estado"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={colIdx === KANBAN_COLS.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveState(f, KANBAN_COLS[colIdx + 1]);
                              }}
                              className="p-1 rounded text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 disabled:opacity-20 cursor-pointer"
                              title="Avançar estado"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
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
                <th className="py-2 pl-3 pr-5 w-16"></th>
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
                    <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        title="Duplicar feira (+1 ano)"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCloneDays(365);
                          setCloneSource(f);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 mr-1 rounded text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-all cursor-pointer inline-flex"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <ChevronRight className="w-4 h-4 text-zinc-300 group-hover:text-zinc-700 inline" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Create Fair Drawer */}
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

      {/* Clone Fair Drawer */}
      <Drawer
        open={!!cloneSource}
        title="Duplicar Feira (Nova Edição)"
        subtitle={cloneSource?.name}
        onClose={() => setCloneSource(null)}
      >
        {cloneSource && (
          <form key={cloneSource.id} onSubmit={handleCloneFair} className="space-y-3.5">
            <Field label="Nome da Nova Edição" required>
              <Input name="name" required defaultValue={suggestCloneName(cloneSource.name)} />
            </Field>
            <Field label="Deslocamento de Datas">
              <Select
                name="shiftDays"
                value={cloneDays}
                onChange={(e) => setCloneDays(Number(e.target.value))}
              >
                <option value={365}>+1 Ano Civil (+365 dias)</option>
                <option value={364}>+52 Semanas (+364 dias · mesmo dia da semana)</option>
                <option value={0}>Manter mesmas datas</option>
              </Select>
            </Field>
            <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200/80 text-[12px] text-zinc-600 space-y-1 tabular-nums">
              <div>
                Montagem: <b className="text-zinc-900">{fmtDate(shiftDate(cloneSource.buildStart, cloneDays))}</b>
              </div>
              <div>
                Evento:{' '}
                <b className="text-zinc-900">
                  {fmtDate(shiftDate(cloneSource.eventStart, cloneDays))} →{' '}
                  {fmtDate(shiftDate(cloneSource.eventEnd, cloneDays))}
                </b>
              </div>
              <div>
                Desmontagem: <b className="text-zinc-900">{fmtDate(shiftDate(cloneSource.dismantleEnd, cloneDays))}</b>
              </div>
            </div>
            <div className="space-y-2 pt-1 text-[12.5px] text-zinc-700">
              <div className="text-[11.5px] font-medium text-zinc-500">Copiar também:</div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" name="copyProjects" defaultChecked /> Projetos / Stands
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" name="copyBudget" defaultChecked /> Linhas de Orçamento base
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" name="copyTeam" /> Equipa habitual (passes repostos para Por pedir)
              </label>
            </div>
            <DrawerActions onCancel={() => setCloneSource(null)} saving={saving} submitLabel="Duplicar e Abrir" />
          </form>
        )}
      </Drawer>
    </div>
  );
}
