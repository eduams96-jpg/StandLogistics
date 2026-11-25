import { useState } from 'react';
import {
  Clock,
  Plus,
  Download,
  Warehouse,
  Printer,
  Flag,
  CheckCircle2,
  Lock,
  Unlock,
  Trash2,
} from 'lucide-react';
import { api, fmtDate, euro } from '../lib/api.js';
import { openTruckManifestPrint, exportAttendanceCsv } from '../lib/truck-manifest.js';
import { Badge } from '../components/Badge.jsx';
import { Drawer } from '../components/Drawer.jsx';
import { Field, Input, Select, Textarea, DrawerActions } from '../components/FormFields.jsx';

function SectionBox({ icon: Icon, title, count, action, children }) {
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

const VENUE_KIND_LABELS = {
  venue_slot: 'Slot de Cais',
  forklift: 'Empilhador',
  empties: 'Vazios / Empties',
};

export function FairOperationsSections({ ws, money, showMontar, showFeira, showFechar, onReload }) {
  const [drawer, setDrawer] = useState(null); // 'attendance' | 'venue'
  const [saving, setSaving] = useState(false);
  const [closeSaved, setCloseSaved] = useState(false);

  const fair = ws?.fair || {};
  const workers = ws?.workers || [];
  const attendance = (ws?.fair_attendance || []).filter((a) => !a.archived);
  const venueDocs = (ws?.fair_transport_doc || []).filter(
    (d) => !d.archived && ['venue_slot', 'forklift', 'empties'].includes(d.docType),
  );
  const trucks = (ws?.truck || []).filter((t) => !t.archived);
  const closeout = (ws?.fair_closeout || []).find((c) => !c.archived) || null;

  const totalNormal = attendance.reduce((s, a) => s + Number(a.normalHours ?? a.hours ?? 0), 0);
  const totalExtra = attendance.reduce((s, a) => s + Number(a.extraHours ?? 0), 0);

  async function handleAddAttendance(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const workerId = fd.get('workerId');
    const found = workers.find((w) => w.id === workerId);
    setSaving(true);
    try {
      await api('/records/fair_attendance', {
        method: 'POST',
        json: {
          fairId: fair.id,
          workerId: workerId || undefined,
          workerName: found ? found.name : fd.get('workerName'),
          date: fd.get('date'),
          type: fd.get('type'),
          normalHours: Number(fd.get('normalHours') || 0),
          extraHours: Number(fd.get('extraHours') || 0),
          notes: fd.get('notes') || '',
        },
      });
      setDrawer(null);
      onReload();
    } finally {
      setSaving(false);
    }
  }

  async function handleAddVenueDoc(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSaving(true);
    try {
      await api('/records/fair_transport_doc', {
        method: 'POST',
        json: {
          fairId: fair.id,
          docType: fd.get('docType'),
          ref: fd.get('ref'),
          gate: fd.get('gate'),
          date: fd.get('date'),
          timeSlot: fd.get('timeSlot'),
          supplierName: fd.get('supplierName'),
          notes: fd.get('notes'),
          status: fd.get('status'),
        },
      });
      setDrawer(null);
      onReload();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCloseout(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      fairId: fair.id,
      lessonsLearned: fd.get('lessonsLearned') || '',
      clientFeedback: fd.get('clientFeedback') || '',
      pendingNotes: fd.get('pendingNotes') || '',
    };
    setSaving(true);
    setCloseSaved(false);
    try {
      if (closeout?.id) {
        await api(`/records/fair_closeout/${encodeURIComponent(closeout.id)}`, { method: 'PATCH', json: payload });
      } else {
        await api('/records/fair_closeout', { method: 'POST', json: payload });
      }
      setCloseSaved(true);
      onReload();
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleClosed() {
    const nextClosed = !(fair.isClosed || fair.state === 'Concluída');
    if (
      !window.confirm(
        nextClosed
          ? `Encerrar a feira "${fair.name}" e marcar como Concluída?`
          : `Reabrir a feira "${fair.name}" para Em preparação?`,
      )
    )
      return;
    try {
      await api('/editions/close', { method: 'POST', json: { fairId: fair.id, closed: nextClosed } });
      await onReload();
    } catch (error) {
      window.alert(error.message);
    }
  }

  async function handleDelete(type, id) {
    if (!window.confirm('Remover este registo?')) return;
    await api(`/records/${type}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    onReload();
  }

  const isClosed = !!(fair.isClosed || fair.state === 'Concluída');

  return (
    <>
      {/* 1. Presenças & Mapa de Horas (Montar / Feira) */}
      {(showMontar || showFeira) && (
        <SectionBox
          icon={Clock}
          title="Presenças & Mapa de Horas"
          count={attendance.length}
          action={
            <>
              {attendance.length > 0 && (
                <button
                  type="button"
                  onClick={() => exportAttendanceCsv(fair, attendance)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Excel Horas
                </button>
              )}
              <button
                type="button"
                onClick={() => setDrawer('attendance')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Registar Horas
              </button>
            </>
          }
        >
          {attendance.length > 0 && (
            <div className="grid grid-cols-3 border-b border-zinc-100 divide-x divide-zinc-100 bg-zinc-50/30 text-[12px]">
              <div className="px-6 py-2.5">
                <span className="text-zinc-500">Horas Normais: </span>
                <b className="text-zinc-900 tabular-nums">{totalNormal.toFixed(1)} h</b>
              </div>
              <div className="px-6 py-2.5">
                <span className="text-zinc-500">Horas Extra: </span>
                <b className="text-amber-700 tabular-nums">{totalExtra.toFixed(1)} h</b>
              </div>
              <div className="px-6 py-2.5">
                <span className="text-zinc-500">Total Acumulado: </span>
                <b className="text-zinc-900 tabular-nums">{(totalNormal + totalExtra).toFixed(1)} h</b>
              </div>
            </div>
          )}
          {!attendance.length ? (
            <div className="px-6 py-5 text-[12.5px] text-zinc-400">
              Sem registos de presenças / horas de subcontratados nesta feira.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead className="text-[11px] text-zinc-400 border-b border-zinc-100">
                <tr>
                  <th className="py-2 pl-6 font-medium">Colaborador</th>
                  <th className="py-2 px-3 font-medium">Data</th>
                  <th className="py-2 px-3 font-medium">Tipo</th>
                  <th className="py-2 px-3 font-medium text-right">Normais</th>
                  <th className="py-2 pr-6 font-medium text-right">Extra</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {attendance.map((a) => (
                  <tr key={a.id} className="hover:bg-zinc-50/90 group">
                    <td className="py-2.5 pl-6 font-medium text-zinc-900">{a.workerName || '—'}</td>
                    <td className="py-2.5 px-3 text-zinc-600 tabular-nums">{fmtDate(a.date)}</td>
                    <td className="py-2.5 px-3">
                      <Badge tone={a.type === 'Subcontratado' ? 'info' : 'muted'}>{a.type || 'Normal'}</Badge>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-zinc-800">
                      {Number(a.normalHours ?? a.hours ?? 0).toFixed(1)} h
                    </td>
                    <td className="py-2.5 pr-6 text-right tabular-nums">
                      <div className="inline-flex items-center gap-2">
                        <span className="text-amber-700 font-medium">{Number(a.extraHours ?? 0).toFixed(1)} h</span>
                        <button
                          type="button"
                          onClick={() => handleDelete('fair_attendance', a.id)}
                          className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-red-600 cursor-pointer"
                          title="Remover"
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
        </SectionBox>
      )}

      {/* 2. Logística de Pavilhão, Slots de Cais & Manifestos (Montar) */}
      {showMontar && (
        <SectionBox
          icon={Warehouse}
          title="Pavilhão: Slots de Cais, Empilhadores & Manifestos"
          count={venueDocs.length + trucks.length}
          action={
            <button
              type="button"
              onClick={() => setDrawer('venue')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Slot / Empilhador / Vazios
            </button>
          }
        >
          {trucks.length > 0 && (
            <div className="px-6 py-3 border-b border-zinc-100 bg-zinc-50/30 flex flex-wrap items-center gap-2">
              <span className="text-[11.5px] text-zinc-500 mr-1">Manifesto A4 por camião:</span>
              {trucks.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => openTruckManifestPrint(fair, tr, ws?.project || [])}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-[11.5px] font-medium text-zinc-800 hover:bg-zinc-100 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-zinc-500" />
                  {tr.plate || tr.carrier || 'Camião'} ({tr.direction || tr.leg || 'Ida'})
                </button>
              ))}
            </div>
          )}

          {!venueDocs.length ? (
            <div className="px-6 py-5 text-[12.5px] text-zinc-400">
              Sem slots de cais, requisições de empilhador ou armazenamento de vazios registados.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {venueDocs.map((d) => (
                <div key={d.id} className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-zinc-50/90 group">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone="info">{VENUE_KIND_LABELS[d.docType] || d.docType}</Badge>
                      <span className="font-medium text-[13px] text-zinc-900">
                        {d.ref || d.supplierName || d.gate || 'Requisição'}
                      </span>
                    </div>
                    <div className="text-[11.5px] text-zinc-500 mt-0.5 tabular-nums">
                      {[d.gate && `Portão/Cais: ${d.gate}`, fmtDate(d.date) !== '—' && fmtDate(d.date), d.timeSlot, d.notes]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone={d.status === 'Confirmado' ? 'ok' : 'warn'}>{d.status || 'Pedido'}</Badge>
                    <button
                      type="button"
                      onClick={() => handleDelete('fair_transport_doc', d.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-red-600 cursor-pointer"
                      title="Remover"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionBox>
      )}

      {/* 3. Encerramento / Pós-Feira (Fechar) */}
      {showFechar && (
        <SectionBox
          icon={Flag}
          title="Encerramento & Pós-Feira"
          action={
            <button
              type="button"
              onClick={handleToggleClosed}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] font-medium cursor-pointer ${
                isClosed
                  ? 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  : 'bg-zinc-900 text-white hover:bg-zinc-800'
              }`}
            >
              {isClosed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {isClosed ? 'Reabrir Feira' : 'Encerrar Feira'}
            </button>
          }
        >
          <div className="grid grid-cols-3 border-b border-zinc-100 divide-x divide-zinc-100 bg-zinc-50/40">
            <div className="px-6 py-3">
              <div className="text-[11px] text-zinc-500">Orçamentado Final</div>
              <div className="text-[15px] font-semibold tabular-nums text-zinc-900 mt-0.5">
                {euro(money?.totais?.orcamentado)}
              </div>
            </div>
            <div className="px-6 py-3">
              <div className="text-[11px] text-zinc-500">Real / Comprometido</div>
              <div className="text-[15px] font-semibold tabular-nums text-zinc-900 mt-0.5">
                {euro(money?.totais?.comprometido)}
              </div>
            </div>
            <div className="px-6 py-3">
              <div className="text-[11px] text-zinc-500">Saldo Final</div>
              <div
                className={`text-[15px] font-semibold tabular-nums mt-0.5 ${
                  (money?.totais?.saldo || 0) < 0 ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {euro(money?.totais?.saldo)}
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveCloseout} className="p-6 space-y-3">
            <Field label="Lições aprendidas / Balanço operacional">
              <Textarea
                name="lessonsLearned"
                rows={2}
                defaultValue={closeout?.lessonsLearned || ''}
                placeholder="O que correu bem e o que melhorar na próxima edição…"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Feedback do Cliente">
                <Textarea
                  name="clientFeedback"
                  rows={2}
                  defaultValue={closeout?.clientFeedback || ''}
                  placeholder="Observações do cliente na entrega do stand…"
                />
              </Field>
              <Field label="Pendências Pós-Feira / Faturas em falta">
                <Textarea
                  name="pendingNotes"
                  rows={2}
                  defaultValue={closeout?.pendingNotes || ''}
                  placeholder="Notas de fecho contabilístico ou devolução de cauções…"
                />
              </Field>
            </div>
            <div className="flex items-center justify-between pt-1">
              <div>
                {closeSaved && (
                  <span className="inline-flex items-center gap-1.5 text-[12px] text-emerald-700 font-medium">
                    <CheckCircle2 className="w-4 h-4" /> Relatório de fecho guardado.
                  </span>
                )}
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-3.5 py-1.5 rounded-md bg-zinc-900 text-white text-[12px] font-medium hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'A guardar…' : 'Guardar Relatório de Fecho'}
              </button>
            </div>
          </form>
        </SectionBox>
      )}

      {/* Drawer: Attendance */}
      <Drawer open={drawer === 'attendance'} title="Registar Presença / Horas" subtitle={fair.name} onClose={() => setDrawer(null)}>
        <form onSubmit={handleAddAttendance} className="space-y-3">
          {workers.length > 0 && (
            <Field label="Colaborador">
              <Select name="workerId" defaultValue={workers[0]?.id || ''}>
                <option value="">— Externo / Subcontratado (escrever abaixo) —</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Nome (se externo / subcontratado)">
            <Input name="workerName" placeholder="Ex: Equipa Subcontratada X" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data" required>
              <Input type="date" name="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
            </Field>
            <Field label="Tipo">
              <Select name="type" defaultValue="Normal">
                <option value="Normal">Normal</option>
                <option value="Subcontratado">Subcontratado</option>
                <option value="Viagem">Dia de Viagem</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Horas Normais">
              <Input type="number" step="0.5" name="normalHours" defaultValue="8" />
            </Field>
            <Field label="Horas Extra">
              <Input type="number" step="0.5" name="extraHours" defaultValue="0" />
            </Field>
          </div>
          <Field label="Notas">
            <Input name="notes" placeholder="Ex: Montagem estrutura principal" />
          </Field>
          <DrawerActions onCancel={() => setDrawer(null)} saving={saving} submitLabel="Registar Horas" />
        </form>
      </Drawer>

      {/* Drawer: Venue Slot / Forklift / Empties */}
      <Drawer
        open={drawer === 'venue'}
        title="Slot de Cais, Empilhador ou Vazios"
        subtitle={fair.name}
        onClose={() => setDrawer(null)}
      >
        <form onSubmit={handleAddVenueDoc} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo" required>
              <Select name="docType" defaultValue="venue_slot">
                <option value="venue_slot">Slot de Cais / Portaria</option>
                <option value="forklift">Empilhador / Grua</option>
                <option value="empties">Armazenamento de Vazios</option>
              </Select>
            </Field>
            <Field label="Estado">
              <Select name="status" defaultValue="Confirmado">
                <option value="Pedido">Pedido</option>
                <option value="Confirmado">Confirmado</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ref. / V-Pass / Senha">
              <Input name="ref" placeholder="Ex: VPASS-8821" />
            </Field>
            <Field label="Portão / Cais / Pavilhão">
              <Input name="gate" placeholder="Ex: Gate 4 · Pav 2" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data">
              <Input type="date" name="date" />
            </Field>
            <Field label="Janela Horária">
              <Input name="timeSlot" placeholder="Ex: 08:30 – 10:30" />
            </Field>
          </div>
          <Field label="Fornecedor / Operador Oficial">
            <Input name="supplierName" placeholder="Ex: Schenker Fair Logistics" />
          </Field>
          <Field label="Notas (tonelagem, nº etiquetas vazios, etc.)">
            <Textarea name="notes" rows={2} placeholder="Ex: Empilhador 2.5t elétrico ou 12 etiquetas de caixas vazias" />
          </Field>
          <DrawerActions onCancel={() => setDrawer(null)} saving={saving} submitLabel="Guardar" />
        </form>
      </Drawer>
    </>
  );
}
