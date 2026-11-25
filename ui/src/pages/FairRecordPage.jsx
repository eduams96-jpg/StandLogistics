import { useEffect, useState, useMemo, useCallback } from 'react';
import {
  MapPin,
  Calendar,
  ArrowRight,
  CheckCircle2,
  Check,
  Plane,
  Truck,
  Users,
  Wallet,
  FolderKanban,
  FileText,
  Pencil,
  BedDouble,
  Plus,
  AlertTriangle,
  CheckSquare,
  Square,
  Trash2,
  Upload,
  Award,
  FileSpreadsheet,
  MessageSquare,
  Download,
  Briefcase,
  Smartphone,
} from 'lucide-react';
import { api, fmtDate, euro } from '../lib/api.js';
import { buildWhatsappBriefing, exportCostsCsv, exportOfflineBriefcaseHtml } from '../lib/fair-exports.js';
import { openProposalPrint } from '../lib/proposal-print.js';
import { uploadFairAttachment, openAttachment, deleteAttachment } from '../lib/attachments.js';
import { Badge, StatusDot } from '../components/Badge.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { EditionsDrawer } from './EditionsDrawer.jsx';
import { FairRecordDrawers } from './FairRecordDrawers.jsx';
import { FairCapaSection } from './FairCapaSection.jsx';
import { FairOperationsSections } from './FairOperationsSections.jsx';
import { fairStatus, AREA_LABELS } from '@models/fair-status/index.js';
import { fairMoney } from '@models/money/fair-money.js';
import { fairPeople } from '@models/people/fair-people.js';
import { fairTransport } from '@models/transport/fair-transport.js';
import { buildFreightQuotesModel } from '@models/transport/quotes.js';
import { localDay } from '@models/fair-status/text.js';

const PHASES = [
  { id: 'orcamentar', num: 1, label: 'Orçamentar' },
  { id: 'preparar', num: 2, label: 'Preparar' },
  { id: 'montar', num: 3, label: 'Montar' },
  { id: 'feira', num: 4, label: 'Feira' },
  { id: 'fechar', num: 5, label: 'Fechar' },
  { id: 'tudo', num: null, label: 'Ver tudo' },
];

const PHASE_ORDER = ['orcamentar', 'preparar', 'montar', 'feira', 'fechar'];
const PASS_STATES = ['Por pedir', 'Pedido', 'Aprovado', 'Emitido / Entregue', 'Não aplicável'];

const AREA_PHASE = {
  orcamento: 'orcamentar',
  projetos: 'orcamentar',
  capa: 'preparar',
  equipa: 'preparar',
  credenciacao: 'preparar',
  viagens: 'preparar',
  alojamento: 'preparar',
  transportes: 'preparar',
  documentos: 'preparar',
  presencas: 'montar',
  encerramento: 'fechar',
};

function toneOf(estado) {
  if (estado === 'ok' || estado === 'pronto') return 'ok';
  if (estado === 'atencao' || estado === 'warn' || estado === 'em_cotacao') return 'warn';
  if (estado === 'critico' || estado === 'bad') return 'bad';
  return 'muted';
}

function Section({ icon: Icon, title, count, action, children }) {
  return (
    <section className="border-b border-zinc-100 last:border-b-0">
      <div className="px-6 py-3 bg-zinc-50/60 border-b border-zinc-100 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900">
          {Icon && <Icon className="w-4 h-4 text-zinc-500" strokeWidth={1.75} />}
          <span>{title}</span>
          {count != null && (
            <span className="text-[11px] font-medium text-zinc-500 bg-zinc-200/60 px-1.5 py-0.2 rounded-full tabular-nums">
              {count}
            </span>
          )}
        </div>
        {action && <div className="flex items-center gap-2">{action}</div>}
      </div>
      <div>{children}</div>
    </section>
  );
}

export function FairRecordPage({ fairId, onFairLoaded, canEdit }) {
  const [ws, setWs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(null);
  const [drawer, setDrawer] = useState(null);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [attachmentError, setAttachmentError] = useState('');

  const openDrawer = (name, record = null) => {
    setEditing(record);
    setDrawer(name);
  };
  const closeDrawer = () => {
    setDrawer(null);
    setEditing(null);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setWorkspaceError('');
    try {
      const data = await api(`/fairs/${encodeURIComponent(fairId)}/workspace`);
      setWs(data);
      onFairLoaded?.(data.fair);
    } catch (error) {
      setWorkspaceError(error.message);
    } finally {
      setLoading(false);
    }
  }, [fairId, onFairLoaded]);

  useEffect(() => {
    load();
  }, [load]);

  const today = useMemo(() => localDay(), []);
  const computed = useMemo(() => {
    if (!ws) return null;
    const money = fairMoney(ws, { today });
    const people = fairPeople(ws, { today });
    const transport = fairTransport(ws, { today });
    const status = fairStatus(ws, { today, people });
    return { money, people, transport, status };
  }, [ws, today]);

  useEffect(() => {
    if (computed && !tab) setTab(computed.status.fase || 'preparar');
  }, [computed, tab]);

  const activeTab = tab || computed?.status?.fase || 'preparar';

  async function updatePass(teamRowId, nextState) {
    await api(`/records/fair_team/${encodeURIComponent(teamRowId)}`, {
      method: 'PATCH',
      json: { badgeStatus: nextState, passState: nextState },
    });
    load();
  }

  async function saveFairEdit(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const patch = Object.fromEntries(fd.entries());
    if (patch.state !== ws.fair.state) patch.isClosed = patch.state === 'Concluída';
    setWorkspaceError('');
    setSaving(true);
    try {
      await api(`/records/fair/${encodeURIComponent(fairId)}`, { method: 'PATCH', json: patch });
      setDrawer(null);
      await load();
    } catch (error) {
      setWorkspaceError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function saveRecord(type, payload, id = null) {
    setWorkspaceError('');
    setSaving(true);
    try {
      if (id) {
        await api(`/records/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, { method: 'PATCH', json: payload });
      } else {
        await api(`/records/${encodeURIComponent(type)}`, { method: 'POST', json: payload });
      }
      closeDrawer();
      await load();
    } catch (error) {
      setWorkspaceError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function updateCapa(item, rec, { state, owner }) {
    const completed = state === 'Concluída';
    if (rec?.id) {
      await api(`/records/requirement/${encodeURIComponent(rec.id)}`, {
        method: 'PATCH',
        json: { state, owner, completed },
      });
    } else {
      await api('/records/requirement', {
        method: 'POST',
        json: {
          fairId,
          qiCapaId: item.id,
          category: item.group,
          title: item.label,
          state,
          owner,
          completed,
        },
      });
    }
    load();
  }

  async function awardQuote(q) {
    if (!window.confirm(`Adjudicar transporte a ${q.carrier} por ${euro(q.priceTotal)} e lançar em Custos?`)) return;
    try {
      await api(`/fairs/${encodeURIComponent(fairId)}/freight-quotes/${encodeURIComponent(q.id)}/award`, { method: 'POST' });
      await load();
    } catch (error) {
      setWorkspaceError(error.message);
    }
  }

  async function toggleTask(t) {
    const nextDone = !(t.state === 'Concluído' || (!t.state && (t.done || t.status === 'Concluída')));
    await api(`/records/task/${encodeURIComponent(t.id)}`, {
      method: 'PATCH',
      json: { state: nextDone ? 'Concluído' : 'Por fazer', done: nextDone, status: nextDone ? 'Concluída' : 'Aberta' },
    });
    load();
  }

  async function deleteRecord(type, id, label = 'este registo') {
    if (!window.confirm(`Remover ${label}?`)) return;
    try {
      await api(`/records/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await load();
    } catch (error) {
      setWorkspaceError(error.message);
    }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAttachmentBusy(true);
    try {
      await handleAttachmentAction(async () => {
        await uploadFairAttachment(fairId, file);
        await load();
      });
    } finally {
      setAttachmentBusy(false);
    }
  }

  async function handleAttachmentAction(action) {
    setAttachmentError('');
    try {
      await action();
    } catch (error) {
      setAttachmentError(error.message);
    }
  }

  const addBtn = (label, targetDrawer) => (
    <button
      type="button"
      onClick={() => openDrawer(targetDrawer, null)}
      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 transition-colors cursor-pointer"
    >
      <Plus className="w-3.5 h-3.5" />
      {label}
    </button>
  );

  if (loading && !ws) {
    return <div className="p-8 text-zinc-400 text-[12.5px]">A carregar ficha da feira…</div>;
  }
  if (!ws || !computed) {
    return <div role="alert" className="p-8 text-red-600 text-[13px]">Não foi possível carregar esta feira. {workspaceError}</div>;
  }

  const f = ws.fair || {};
  const { money, people, transport, status } = computed;
  const quotesModel = buildFreightQuotesModel({ transportDocs: ws.fair_transport_doc || [], fair: f });
  const pct = status.preparacao.pct;
  const currentPhaseIdx = PHASE_ORDER.indexOf(status.fase);
  const showPhase = (p) => activeTab === 'tudo' || activeTab === p;

  const phaseCounts = {};
  for (const p of status.pendencias) {
    const ph = AREA_PHASE[p.area] || 'preparar';
    phaseCounts[ph] = (phaseCounts[ph] || 0) + 1;
  }

  const execPct = money.totais.orcamentado
    ? Math.min(100, Math.round((money.totais.comprometido / money.totais.orcamentado) * 100))
    : 0;
  const overBudget = money.totais.orcamentado > 0 && money.totais.comprometido > money.totais.orcamentado;

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* LEFT PROPERTIES RAIL (Twenty CRM Record Sidebar) */}
      <aside className="w-[300px] shrink-0 bg-[#fafafa] border-r border-zinc-200/80 overflow-y-auto flex flex-col">
        <div className="p-5 border-b border-zinc-200/70">
          <div className="flex items-start gap-3">
            <Avatar name={f.name} size="md" shape="rounded" />
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-1">
                <h1 className="text-[15.5px] font-semibold text-zinc-950 leading-snug truncate">
                  {f.name || 'Feira'}
                </h1>
                <button
                  type="button"
                  onClick={() => setDrawer('edit-fair')}
                  title="Editar feira"
                  className="p-1 rounded-md text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-900 cursor-pointer shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[11.5px] text-zinc-500">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{[f.city, f.country].filter(Boolean).join(' · ') || 'Sem local'}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 p-3 rounded-lg bg-white border border-zinc-200/80 flex items-center gap-3">
            <svg width="44" height="44" viewBox="0 0 36 36" className="shrink-0">
              <circle cx="18" cy="18" r="15" fill="none" stroke="#f4f4f5" strokeWidth="3.5" />
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="none"
                stroke={
                  status.semaforo.estado === 'ok'
                    ? '#16a34a'
                    : status.semaforo.estado === 'bad'
                      ? '#dc2626'
                      : '#d97706'
                }
                strokeWidth="3.5"
                strokeDasharray={`${pct} 100`}
                strokeLinecap="round"
                transform="rotate(-90 18 18)"
              />
              <text x="18" y="21.5" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#171717">
                {pct}%
              </text>
            </svg>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <Badge tone={toneOf(status.semaforo.estado)}>{status.semaforo.label}</Badge>
              </div>
              <div className="text-[11.5px] text-zinc-500 mt-1">
                {status.semaforo.ok} de {status.semaforo.total} áreas em dia
              </div>
            </div>
          </div>
        </div>

        {/* Properties + Budget bar */}
        <div className="p-5 border-b border-zinc-200/70 space-y-2.5 text-[12px]">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">Detalhes</div>
          <div className="flex justify-between gap-2">
            <span className="text-zinc-500">Estado</span>
            <Badge tone="info">{f.state || '—'}</Badge>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-zinc-500 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-zinc-400" /> Montagem
            </span>
            <span className="tabular-nums text-zinc-800">{fmtDate(f.buildStart)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-zinc-500 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-zinc-400" /> Evento
            </span>
            <span className="tabular-nums text-zinc-800 font-medium">
              {fmtDate(f.eventStart)} → {fmtDate(f.eventEnd)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-zinc-500 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-zinc-400" /> Desmontagem
            </span>
            <span className="tabular-nums text-zinc-800">{fmtDate(f.dismantleEnd)}</span>
          </div>

          <div className="pt-3 mt-1 border-t border-zinc-200/60 space-y-1.5">
            <div className="flex justify-between text-[11.5px]">
              <span className="text-zinc-500">Execução financeira</span>
              <span className={`tabular-nums font-semibold ${overBudget ? 'text-red-600' : 'text-zinc-900'}`}>
                {execPct}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-zinc-200 overflow-hidden">
              <div
                className={`h-full rounded-full ${overBudget ? 'bg-red-500' : 'bg-zinc-900'}`}
                style={{ width: `${execPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-zinc-500 tabular-nums">
              <span>{euro(money.totais.comprometido)}</span>
              <span>de {euro(money.totais.orcamentado)}</span>
            </div>
          </div>
        </div>

        {/* Compact O que falta */}
        <div className="p-4 flex-1">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
              O que falta ({status.pendencias.length})
            </span>
          </div>
          {!status.pendencias.length ? (
            <div className="px-2 py-3 text-[12px] text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Tudo em dia.
            </div>
          ) : (
            <div className="space-y-1">
              {status.pendencias.slice(0, 6).map((p, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setTab(AREA_PHASE[p.area] || 'preparar')}
                  className="w-full text-left px-2.5 py-2 rounded-lg bg-white/70 border border-transparent hover:border-zinc-200 hover:bg-white transition-all flex items-start gap-2.5 cursor-pointer group"
                >
                  <span className="mt-1.5">
                    <StatusDot tone={toneOf(p.gravidade)} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                      {AREA_LABELS[p.area] || p.area}
                    </div>
                    <div className="text-[12px] text-zinc-800 leading-snug">{p.texto}</div>
                    {p.prazo && <div className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">{fmtDate(p.prazo)}</div>}
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-zinc-300 group-hover:text-zinc-700 mt-1 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT MAIN WORKSPACE */}
      <div className="flex-1 min-w-0 flex flex-col bg-white overflow-hidden">
        {workspaceError && <div role="alert" className="px-6 py-2 text-sm text-red-700">{workspaceError}</div>}
        {/* Visual Phase Stepper */}
        <div className="px-6 py-2.5 border-b border-zinc-200/80 bg-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto" role="tablist">
            {PHASES.map((ph) => {
              const on = activeTab === ph.id;
              const idx = PHASE_ORDER.indexOf(ph.id);
              const done = idx >= 0 && currentPhaseIdx >= 0 && idx < currentPhaseIdx && !(phaseCounts[ph.id] > 0);
              const cnt = ph.id === 'tudo' ? status.pendencias.length : phaseCounts[ph.id] || 0;
              return (
                <button
                  key={ph.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setTab(ph.id)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                    on
                      ? 'bg-zinc-900 text-white font-medium shadow-xs'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                  }`}
                >
                  {done ? (
                    <Check className={`w-3.5 h-3.5 ${on ? 'text-emerald-300' : 'text-emerald-600'}`} />
                  ) : ph.num ? (
                    <span className={`text-[10.5px] ${on ? 'text-zinc-400' : 'text-zinc-400'}`}>{ph.num}.</span>
                  ) : null}
                  <span>{ph.label}</span>
                  {cnt > 0 && (
                    <span
                      className={`text-[10.5px] px-1.5 rounded-full tabular-nums ${
                        on ? 'bg-white/20 text-white' : 'bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {cnt}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openDrawer('whatsapp', null)}
              title="Briefing WhatsApp da Feira"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 bg-white text-[11.5px] text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
              WhatsApp
            </button>
            <button type="button" onClick={() => openDrawer('editions')} className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11.5px] text-zinc-700 hover:bg-zinc-50">Comparar edições</button>
            <button
              type="button"
              onClick={() => exportCostsCsv(f, money)}
              title="Exportar Apuramento de Custos (Excel / CSV)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 bg-white text-[11.5px] text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-zinc-500" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => exportOfflineBriefcaseHtml(ws, computed)}
              title="Descarregar Mala Digital Offline (.html)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 bg-white text-[11.5px] text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 cursor-pointer"
            >
              <Briefcase className="w-3.5 h-3.5 text-zinc-500" />
              Mala Offline
            </button>
            <a
              href={`/field.html?fairId=${encodeURIComponent(fairId)}`}
              target="_blank"
              rel="noreferrer"
              title="Abrir Modo Terreno (Telemóvel)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 bg-white text-[11.5px] text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950"
            >
              <Smartphone className="w-3.5 h-3.5 text-zinc-500" />
              Terreno
            </a>
          </div>
        </div>

        {/* Scrollable flat sections */}
        <div className="flex-1 overflow-y-auto">
          {showPhase('orcamentar') && (
            <>
              <Section
                icon={FolderKanban}
                title="Projetos / Stands"
                count={(ws.project || []).length}
                action={addBtn('Projeto', 'project')}
              >
                {!(ws.project || []).length ? (
                  <div className="px-6 py-6 text-[12.5px] text-zinc-400">Sem projetos registados.</div>
                ) : (
                  <table className="w-full text-left border-collapse text-[12.5px]">
                    <thead className="text-[11px] text-zinc-400 border-b border-zinc-100">
                      <tr>
                        <th className="py-2 pl-6 font-medium">Projeto</th>
                        <th className="py-2 px-3 font-medium">Cliente</th>
                        <th className="py-2 px-3 font-medium">Pavilhão / Stand</th>
                        <th className="py-2 pr-6 font-medium text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {ws.project.map((p) => (
                        <tr
                          key={p.id}
                          onClick={() => openDrawer('project', p)}
                          className="hover:bg-zinc-50/90 group cursor-pointer"
                        >
                          <td className="py-2.5 pl-6 font-medium text-zinc-900">{p.projectName || p.name}</td>
                          <td className="py-2.5 px-3 text-zinc-600">{p.client || '—'}</td>
                          <td className="py-2.5 px-3 text-zinc-500">
                            {[p.hall, p.stand].filter(Boolean).join(' · ') || '—'}
                          </td>
                          <td className="py-2.5 pr-6 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openProposalPrint(f, p, money, 'pt');
                                }}
                                title="Imprimir Proposta (PT)"
                                className="opacity-0 group-hover:opacity-100 px-1.5 py-0.5 rounded border border-zinc-200 bg-white text-[10.5px] font-medium text-zinc-600 hover:text-zinc-950 hover:bg-zinc-50 transition-all cursor-pointer"
                              >
                                Proposta PT
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openProposalPrint(f, p, money, 'en');
                                }}
                                title="Print Proposal (EN)"
                                className="opacity-0 group-hover:opacity-100 px-1.5 py-0.5 rounded border border-zinc-200 bg-white text-[10.5px] font-medium text-zinc-600 hover:text-zinc-950 hover:bg-zinc-50 transition-all cursor-pointer"
                              >
                                EN
                              </button>
                              <Badge tone="info">{p.state || p.status || 'Ativo'}</Badge>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteRecord('project', p.id, p.projectName || p.name || 'este projeto');
                                }}
                                title="Remover"
                                className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-red-600 hover:bg-red-50 transition-all cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Section>

              <Section
                icon={Wallet}
                title="Apuramento de Custos"
                count={money.rubricas.length}
                action={
                  <>
                    {addBtn('Orçamento', 'add-budget')}
                    {addBtn('Custo / Fatura', 'add-cost')}
                  </>
                }
              >
                <div className="grid grid-cols-4 border-b border-zinc-100 divide-x divide-zinc-100 bg-zinc-50/30">
                  {[
                    ['Orçamentado', euro(money.totais.orcamentado), 'text-zinc-900'],
                    ['Comprometido', euro(money.totais.comprometido), overBudget ? 'text-red-600' : 'text-zinc-900'],
                    ['Faturado', euro(money.totais.faturado), 'text-zinc-900'],
                    [
                      'Saldo',
                      euro(money.totais.saldo),
                      money.totais.saldo < 0 ? 'text-red-600' : 'text-emerald-700',
                    ],
                  ].map(([lbl, val, cls]) => (
                    <div key={lbl} className="px-6 py-3">
                      <div className="text-[11px] text-zinc-500">{lbl}</div>
                      <div className={`text-[15px] font-semibold tabular-nums mt-0.5 ${cls}`}>{val}</div>
                    </div>
                  ))}
                </div>
                <table className="w-full text-left border-collapse text-[12.5px] tabular-nums">
                  <thead className="text-[11px] text-zinc-400 border-b border-zinc-100">
                    <tr>
                      <th className="py-2 pl-6 font-medium">Rubrica</th>
                      <th className="py-2 px-3 font-medium text-right">Orçamentado</th>
                      <th className="py-2 px-3 font-medium text-right">Adjudicado</th>
                      <th className="py-2 px-3 font-medium text-right">Gasto</th>
                      <th className="py-2 pr-6 font-medium text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {money.rubricas.map((r) => (
                      <tr key={r.rubrica} className="hover:bg-zinc-50/90">
                        <td className="py-2.5 pl-6 font-medium text-zinc-900">{r.rubrica}</td>
                        <td className="py-2.5 px-3 text-right text-zinc-600">
                          {r.orcamentado ? euro(r.orcamentado) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-zinc-600">
                          {r.adjudicado ? euro(r.adjudicado) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-zinc-600">{r.gasto ? euro(r.gasto) : '—'}</td>
                        <td
                          className={`py-2.5 pr-6 text-right font-medium ${
                            r.saldo < 0 ? 'text-red-600' : r.saldo > 0 ? 'text-emerald-700' : 'text-zinc-400'
                          }`}
                        >
                          {r.orcamentado || r.comprometido ? euro(r.saldo) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Section>
            </>
          )}

          {showPhase('preparar') && (
            <>
              <Section
                icon={Users}
                title="Equipa & Credenciação"
                count={people.pessoas.length}
                action={
                  <>
                    {people.pessoas.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openDrawer('agency-itineraries', null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 transition-colors cursor-pointer"
                      >
                        <Plane className="w-3.5 h-3.5 text-zinc-500" />
                        Agência & Itinerários
                      </button>
                    )}
                    {addBtn('Pessoa', 'add-team')}
                  </>
                }
              >
                {!people.pessoas.length ? (
                  <div className="px-6 py-6 text-[12.5px] text-zinc-400">Sem pessoas atribuídas a esta feira.</div>
                ) : (
                  <table className="w-full text-left border-collapse text-[12.5px]">
                    <thead className="text-[11px] text-zinc-400 border-b border-zinc-100">
                      <tr>
                        <th className="py-2 pl-6 font-medium">Pessoa</th>
                        <th className="py-2 px-3 font-medium">Função</th>
                        <th className="py-2 px-3 font-medium">Passe</th>
                        <th className="py-2 px-3 font-medium">Docs</th>
                        <th className="py-2 px-3 font-medium">Voos</th>
                        <th className="py-2 pr-6 font-medium">Hotel · Quarto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {people.pessoas.map((p) => (
                        <tr key={p.workerId} className="hover:bg-zinc-50/90">
                          <td className="py-2.5 pl-6 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={p.nome} />
                              <span className="font-medium text-zinc-900">{p.nome}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-zinc-600">{p.funcao || '—'}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <select
                              value={p.passe || 'Por pedir'}
                              onChange={(e) => p.teamId && updatePass(p.teamId, e.target.value)}
                              className="border border-zinc-200 rounded-md px-2 py-1 text-[12px] bg-white hover:border-zinc-300 outline-none"
                            >
                              {PASS_STATES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {p.docsEmFalta?.length ? (
                              <Badge tone="bad">{p.docsEmFalta.length} em falta</Badge>
                            ) : (
                              <Badge tone="ok">Em dia</Badge>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-[12px] text-zinc-600 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <Plane className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                              {p.ida ? p.ida.rota || 'Ida ok' : <span className="text-zinc-400">Sem ida</span>}
                              <span className="text-zinc-300">·</span>
                              {p.volta ? p.volta.rota || 'Volta ok' : <span className="text-zinc-400">Sem volta</span>}
                            </span>
                          </td>
                          <td className="py-2.5 pr-6 text-[12px] text-zinc-600">
                            <span className="inline-flex items-center gap-1.5">
                              <BedDouble className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                              {p.alojamento ? (
                                <span>
                                  {p.alojamento.hotel}{' '}
                                  <span className="text-zinc-400">· {p.alojamento.quarto || 'sem quarto'}</span>
                                </span>
                              ) : (
                                <span className="text-zinc-400">Sem hotel</span>
                              )}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Section>

              <Section
                icon={Truck}
                title="Transportes & Cotações"
                action={
                  <>
                    {addBtn('Cotação', 'freight-quote')}
                    {addBtn('Camião', 'truck')}
                  </>
                }
              >
                <div className="grid grid-cols-2 divide-x divide-zinc-100">
                  {['ida', 'volta'].map((leg) => {
                    const p = transport.pernas[leg];
                    const stateLabel =
                      {
                        sem_transporte: 'Sem transporte',
                        em_cotacao: 'Em cotação',
                        adjudicado: 'Adjudicado',
                        em_transito: 'Em trânsito',
                        entregue: 'Entregue',
                        confirmado: 'Confirmado',
                        concluido: 'Concluído',
                      }[p.estado] || String(p.estado || '').replace(/_/g, ' ');
                    return (
                      <div key={leg} className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-zinc-50/70">
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                            {leg === 'ida' ? 'Exportação' : 'Importação'}
                          </div>
                          <div className="font-medium text-[13.5px] text-zinc-900 mt-0.5">
                            {leg === 'ida' ? 'Transporte de Ida' : 'Transporte de Volta'}
                          </div>
                          <div className="text-[12px] text-zinc-500 mt-0.5">
                            {p.adjudicacao
                              ? `${p.adjudicacao.transportadora} · ${euro(p.adjudicacao.valor)}`
                              : p.cotacoes
                                ? `${p.cotacoes} cotações recebidas`
                                : 'Sem cotações nem camiões'}
                          </div>
                        </div>
                        <Badge tone={toneOf(p.estado)}>{stateLabel}</Badge>
                      </div>
                    );
                  })}
                </div>

                {quotesModel.quotes.length > 0 && (
                  <div className="border-t border-zinc-100 divide-y divide-zinc-100">
                    {quotesModel.quotes.map((q) => (
                      <div
                        key={q.id}
                        className="px-6 py-2.5 flex items-center justify-between gap-4 hover:bg-zinc-50/80 text-[12.5px]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-zinc-900">{q.carrier || 'Transportadora'}</span>
                            <span className="text-[11px] text-zinc-400">{q.vehicleType || 'Frete'}</span>
                            {q.isCheapest && q.status === 'Recebida' && <Badge tone="ok">Melhor preço</Badge>}
                          </div>
                          <div className="text-[11.5px] text-zinc-500 tabular-nums">
                            {q.transitDays ? `${q.transitDays} dias trânsito · ` : ''}
                            {q.pernas.join(' + ').toUpperCase()}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-semibold tabular-nums text-zinc-900">{euro(q.priceTotal)}</span>
                          {q.status === 'Recebida' ? (
                            <button
                              type="button"
                              onClick={() => awardQuote(q)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-900 text-white text-[11.5px] font-medium hover:bg-zinc-800 cursor-pointer"
                            >
                              <Award className="w-3.5 h-3.5" />
                              Adjudicar
                            </button>
                          ) : (
                            <Badge tone={q.status === 'Adjudicada' ? 'ok' : 'muted'}>{q.status}</Badge>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {(ws.truck || []).length > 0 && (
                  <div className="border-t border-zinc-100 divide-y divide-zinc-100">
                    {ws.truck.map((tr) => (
                      <div
                        key={tr.id}
                        onClick={() => openDrawer('truck', tr)}
                        className="px-6 py-2.5 flex items-center justify-between gap-4 hover:bg-zinc-50/90 cursor-pointer text-[12.5px] group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Truck className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <span className="font-medium text-zinc-900">{tr.carrier || tr.supplierName || 'Camião'}</span>
                          {tr.plate && <span className="text-zinc-500 tabular-nums">{tr.plate}</span>}
                          <Badge tone="muted">{tr.direction || (tr.leg === 'volta' ? 'Volta' : 'Ida')}</Badge>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11.5px] text-zinc-500 tabular-nums">
                            {fmtDate(tr.loadingDate)} → {fmtDate(tr.arrivalDate)}
                          </span>
                          <Badge tone={tr.status === 'Confirmado' || tr.status === 'Entregue' ? 'ok' : 'warn'}>
                            {tr.status || 'Em cotação'}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Section>

              <Section
                icon={Plane}
                title="Viagens"
                count={(ws.travel || []).length}
                action={addBtn('Viagem', 'travel')}
              >
                {!(ws.travel || []).length ? (
                  <div className="px-6 py-5 text-[12.5px] text-zinc-400">Sem viagens registadas.</div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {ws.travel.map((t) => (
                      <div
                        key={t.id}
                        onClick={() => openDrawer('travel', t)}
                        className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-zinc-50/90 group cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-7 h-7 rounded-md bg-zinc-100 text-zinc-600 grid place-items-center">
                            <Plane className="w-3.5 h-3.5" />
                          </span>
                          <div>
                            <div className="font-medium text-zinc-900">
                              {t.type || 'Viagem'} ·{' '}
                              {[t.origin, t.destination].filter(Boolean).join(' → ') || t.company}
                            </div>
                            <div className="text-[11.5px] text-zinc-500 tabular-nums">
                              {fmtDate(t.date || t.departureDate)}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone={t.status === 'Adjudicado' || t.status === 'Confirmado' ? 'ok' : 'warn'}>
                            {t.status || 'Em cotação'}
                          </Badge>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteRecord('travel', t.id, 'esta viagem');
                            }}
                            title="Remover"
                            className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-red-600 hover:bg-red-50 transition-all cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Section>

              <Section
                icon={BedDouble}
                title="Alojamento"
                count={(ws.accommodation || []).length}
                action={
                  <>
                    {(ws.accommodation || []).length > 0 && (
                      <button
                        type="button"
                        onClick={() => openDrawer('rooming-list', null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 transition-colors cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Rooming List
                      </button>
                    )}
                    {addBtn('Alojamento', 'accommodation')}
                  </>
                }
              >
                {!(ws.accommodation || []).length ? (
                  <div className="px-6 py-5 text-[12.5px] text-zinc-400">Sem alojamento registado.</div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {ws.accommodation.map((a) => (
                      <div
                        key={a.id}
                        onClick={() => openDrawer('accommodation', a)}
                        className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-zinc-50/90 group cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-7 h-7 rounded-md bg-zinc-100 text-zinc-600 grid place-items-center">
                            <BedDouble className="w-3.5 h-3.5" />
                          </span>
                          <div>
                            <div className="font-medium text-zinc-900">{a.name || a.hotel || 'Hotel'}</div>
                            <div className="text-[11.5px] text-zinc-500 tabular-nums">
                              {fmtDate(a.checkIn)} → {fmtDate(a.checkOut)}
                              {(a.workerIds || []).length > 0 && ` · ${a.workerIds.length} hóspede(s)`}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone={a.status === 'Confirmado' || a.status === 'Pago' ? 'ok' : 'warn'}>
                            {a.status || 'Por reservar'}
                          </Badge>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteRecord('accommodation', a.id, a.name || 'este alojamento');
                            }}
                            title="Remover"
                            className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-red-600 hover:bg-red-50 transition-all cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Section>

              <FairCapaSection fairId={fairId} requirements={ws.requirement || []} onUpdateCapa={updateCapa} />
            </>
          )}

          {(showPhase('montar') || showPhase('feira') || showPhase('fechar')) && (
            <>
              <FairOperationsSections
                ws={ws}
                money={money}
                showMontar={showPhase('montar')}
                showFeira={showPhase('feira')}
                showFechar={showPhase('fechar')}
                onReload={load}
              />

              <Section
                icon={CheckSquare}
                title="Tarefas & Requisitos"
                count={(ws.task || []).length}
                action={addBtn('Tarefa', 'add-task')}
              >
                {!(ws.task || []).length ? (
                  <div className="px-6 py-5 text-[12.5px] text-zinc-400">Sem tarefas registadas nesta feira.</div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {ws.task.filter((t) => !t.archived).map((t) => {
                      const done = t.state === 'Concluído' || (!t.state && (t.done || t.status === 'Concluída'));
                      const due = t.due ?? t.dueDate;
                      return (
                        <div
                          key={t.id}
                          onClick={() => toggleTask(t)}
                          className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-zinc-50/90 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {done ? (
                              <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-zinc-300 shrink-0" />
                            )}
                            <span
                              className={`text-[13px] truncate ${
                                done ? 'line-through text-zinc-400' : 'text-zinc-900 font-medium'
                              }`}
                            >
                              {t.title || t.name || 'Tarefa'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {due && (
                              <span className="text-[11.5px] text-zinc-500 tabular-nums">{fmtDate(due)}</span>
                            )}
                            <Badge tone={done ? 'ok' : t.priority === 'Alta' ? 'bad' : 'muted'}>
                              {done ? 'Concluída' : t.priority || 'Aberta'}
                            </Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Section>

              <Section
                icon={AlertTriangle}
                title="Ocorrências em Obra / Feira"
                count={(ws.occurrence || []).length}
                action={addBtn('Ocorrência', 'occurrence')}
              >
                {!(ws.occurrence || []).length ? (
                  <div className="px-6 py-5 text-[12.5px] text-zinc-400">Sem ocorrências registadas.</div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {ws.occurrence.map((o) => (
                      <div
                        key={o.id}
                        onClick={() => openDrawer('occurrence', o)}
                        className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-zinc-50/90 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-zinc-900 text-[13px]">{o.title || o.description}</div>
                          {o.notes && <div className="text-[11.5px] text-zinc-500 truncate mt-0.5">{o.notes}</div>}
                        </div>
                        <Badge tone={o.status === 'Resolvida' ? 'ok' : o.severity === 'Crítica' ? 'bad' : 'warn'}>
                          {o.status === 'Resolvida' ? 'Resolvida' : o.severity || o.status || 'Aberta'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </Section>

              <Section
                icon={FileText}
                title="Documentos & Ficheiros"
                count={(ws.files || []).length}
                action={
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 transition-colors cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Anexar Ficheiro
                    <input type="file" onChange={handleFileUpload} disabled={attachmentBusy} className="hidden" />
                  </label>
                }
              >
                {attachmentError && <div role="alert" className="px-6 py-2 text-sm text-red-700">{attachmentError}</div>}
                {!(ws.files || []).length ? (
                  <div className="px-6 py-5 text-[12.5px] text-zinc-400">Sem ficheiros anexados a esta feira.</div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {ws.files.map((fl) => (
                      <div
                        key={fl.id}
                        onClick={() => handleAttachmentAction(() => openAttachment(fl.id, { inline: true }))}
                        className="px-6 py-2.5 flex items-center justify-between gap-3 text-[12.5px] hover:bg-zinc-50/90 cursor-pointer group"
                      >
                        <span className="text-zinc-800 font-medium truncate hover:underline">
                          {fl.originalName || fl.file_name || fl.name}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-zinc-400 tabular-nums">
                            {Math.round((fl.size || 0) / 1024)} KB
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAttachmentAction(() => openAttachment(fl.id, { inline: false }));
                            }}
                            title="Descarregar"
                            className="p-1 rounded text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (!window.confirm('Remover este anexo?')) return;
                              await handleAttachmentAction(async () => {
                                await deleteAttachment(fl.id);
                                await load();
                              });
                            }}
                            title="Remover anexo"
                            className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
            </>
          )}
        </div>
      </div>

      {drawer === 'editions' && <EditionsDrawer fair={f} fairs={ws.allFairs} canEdit={canEdit} onClose={closeDrawer} />}
      <FairRecordDrawers
        drawer={drawer}
        editing={editing}
        fair={f}
        workers={ws.workers || []}
        people={people.pessoas || []}
        accommodations={ws.accommodation || []}
        whatsappText={buildWhatsappBriefing(ws, computed)}
        saving={saving}
        onClose={closeDrawer}
        onSaveFair={saveFairEdit}
        onSaveRecord={saveRecord}
      />
    </div>
  );
}
