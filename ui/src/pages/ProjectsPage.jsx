import { useEffect, useState, useMemo, useCallback } from 'react';
import { Plus, Search, ChevronRight } from 'lucide-react';
import { api } from '../lib/api.js';
import { Badge } from '../components/Badge.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { Drawer } from '../components/Drawer.jsx';
import { Field, Input, Select, DrawerActions } from '../components/FormFields.jsx';

export function ProjectsPage({ onOpenFair }) {
  const [projects, setProjects] = useState([]);
  const [fairs, setFairs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([api('/records/project'), api('/records/fair?archived=all')])
      .then(([pRes, fRes]) => {
        setProjects(pRes.items || []);
        setFairs(fRes.items || []);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const fairMap = useMemo(() => new Map(fairs.map((f) => [f.id, f])), [fairs]);

  const filtered = useMemo(() => {
    if (!q) return projects;
    const ql = q.toLowerCase();
    return projects.filter((p) => {
      const f = fairMap.get(p.fairId);
      const hay = `${p.name || p.projectName || ''} ${p.client || p.clientName || ''} ${p.hall || ''} ${p.stand || ''} ${f?.name || ''}`.toLowerCase();
      return hay.includes(ql);
    });
  }, [projects, fairMap, q]);

  async function handleCreate(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(fd.entries());
    if (body.areaM2) body.areaM2 = Number(body.areaM2);
    if (body.saleValue) body.saleValue = Number(body.saleValue);
    setSaving(true);
    try {
      await api('/records/project', { method: 'POST', json: body });
      setDrawerOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-5 py-2.5 border-b border-zinc-100 flex items-center justify-between gap-3">
        <div className="text-[12.5px] text-zinc-500">
          <b className="text-zinc-900 tabular-nums">{filtered.length}</b> projetos / stands
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filtrar projetos ou clientes…"
              className="pl-8 pr-3 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[12px] focus:bg-white focus:border-zinc-400 outline-none w-56"
            />
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 text-white text-[12px] font-medium hover:bg-zinc-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Projeto
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="p-8 text-zinc-400 text-[12.5px]">A carregar projetos…</div>
        ) : !filtered.length ? (
          <div className="p-12 text-center text-zinc-500 text-[13px]">Nenhum projeto encontrado.</div>
        ) : (
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-zinc-50/95 backdrop-blur-xs border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
              <tr>
                <th className="py-2 pl-5 pr-3">Projeto / Stand</th>
                <th className="py-2 px-3">Cliente</th>
                <th className="py-2 px-3">Feira</th>
                <th className="py-2 px-3">Pavilhão / Stand</th>
                <th className="py-2 px-3 text-right">Área</th>
                <th className="py-2 px-3">Estado</th>
                <th className="py-2 pl-3 pr-5 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.map((p) => {
                const fair = fairMap.get(p.fairId);
                return (
                  <tr
                    key={p.id}
                    onClick={() => p.fairId && onOpenFair(p.fairId)}
                    className="hover:bg-zinc-50/90 transition-colors cursor-pointer group"
                  >
                    <td className="py-2.5 pl-5 pr-3 font-medium text-zinc-900">{p.projectName || p.name || '—'}</td>
                    <td className="py-2.5 px-3 text-zinc-600">{p.client || p.clientName || '—'}</td>
                    <td className="py-2.5 px-3">
                      {fair ? (
                        <div className="flex items-center gap-2">
                          <Avatar name={fair.name} shape="square" />
                          <span className="text-zinc-700">{fair.name}</span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-500">
                      {[p.hall, p.stand || p.standNumber].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-zinc-600">
                      {p.areaM2 ? `${p.areaM2} m²` : '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge tone={p.status === 'Concluído' ? 'ok' : 'info'}>{p.status || p.state || 'Ativo'}</Badge>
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

      <Drawer open={drawerOpen} title="Novo Projeto / Stand" onClose={() => setDrawerOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-3">
          <Field label="Feira" required>
            <Select name="fairId" required defaultValue={fairs[0]?.id || ''}>
              {fairs.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Nome do Projeto / Stand" required>
            <Input name="name" required placeholder="Ex: Stand Calçado Atlântico 64m²" />
          </Field>
          <Field label="Cliente">
            <Input name="client" placeholder="Ex: Calçado Atlântico" />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Pavilhão">
              <Input name="hall" placeholder="Pav 2" />
            </Field>
            <Field label="Stand">
              <Input name="stand" placeholder="B14" />
            </Field>
            <Field label="Área (m²)">
              <Input type="number" step="0.5" name="areaM2" placeholder="64" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor de Venda (€)">
              <Input type="number" step="0.01" name="saleValue" placeholder="28500" />
            </Field>
            <Field label="Estado">
              <Select name="status" defaultValue="Em produção">
                <option value="Orçamentação">Orçamentação</option>
                <option value="Aprovado">Aprovado</option>
                <option value="Em produção">Em produção</option>
                <option value="Concluído">Concluído</option>
              </Select>
            </Field>
          </div>
          <DrawerActions onCancel={() => setDrawerOpen(false)} saving={saving} submitLabel="Criar Projeto" />
        </form>
      </Drawer>
    </div>
  );
}
