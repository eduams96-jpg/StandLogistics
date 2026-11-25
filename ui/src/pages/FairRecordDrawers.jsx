import { useState } from 'react';
import { Copy, Check, Printer } from 'lucide-react';
import { Drawer } from '../components/Drawer.jsx';
import { Field, Input, Select, Textarea, DrawerActions } from '../components/FormFields.jsx';
import { fmtDate } from '../lib/api.js';
import { buildAgencyListText, buildWorkerItineraryText } from '../lib/travel-comms.js';

const FAIR_STATES = ['Planeada', 'Em preparação', 'Em curso', 'Concluída', 'Cancelada'];
const PASS_STATES = ['Por pedir', 'Pedido', 'Aprovado', 'Emitido / Entregue', 'Não aplicável'];
const BUDGET_CATEGORIES = [
  'Camiões',
  'Empilhador',
  'Armazenamento',
  'Antecipações',
  'Porta Paletes Elétrico / Manual Lift',
  'Hotel',
  'Despesas de Mobilidade',
  'Viagens',
  'Outras despesas',
];

export function FairRecordDrawers({
  drawer,
  editing,
  fair,
  workers = [],
  people = [],
  accommodations = [],
  whatsappText = '',
  saving,
  onClose,
  onSaveFair,
  onSaveRecord,
}) {
  const [copied, setCopied] = useState(false);

  async function handleSubmit(type, e, transform) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const raw = Object.fromEntries(fd.entries());
    const payload = transform ? transform(raw, fd) : raw;
    await onSaveRecord(type, payload, editing?.id || null);
  }

  const workerMap = new Map(workers.map((w) => [w.id, w]));
  const roomingText = accommodations
    .map((a) => {
      const names = (a.workerIds || []).map((id) => workerMap.get(id)?.name || id).filter(Boolean);
      return [
        `Hotel: ${a.name || a.hotel || 'Hotel'}`,
        `Datas: ${fmtDate(a.checkIn)} → ${fmtDate(a.checkOut)}`,
        `Estado: ${a.status || 'Por reservar'}`,
        `Hóspedes (${names.length}): ${names.length ? names.join(', ') : 'Por atribuir'}`,
        a.notes ? `Notas: ${a.notes}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n\n---\n\n');

  function copyRooming() {
    navigator.clipboard?.writeText(`ROOMING LIST — ${fair.name}\n\n${roomingText}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <>
      {/* Edit Fair */}
      <Drawer open={drawer === 'edit-fair'} title="Editar Feira" subtitle={fair.name} onClose={onClose}>
        <form onSubmit={onSaveFair} className="space-y-3">
          <Field label="Nome" required>
            <Input name="name" defaultValue={fair.name || ''} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cidade">
              <Input name="city" defaultValue={fair.city || ''} />
            </Field>
            <Field label="País">
              <Input name="country" defaultValue={fair.country || ''} />
            </Field>
          </div>
          <Field label="Recinto">
            <Input name="venue" defaultValue={fair.venue || ''} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Estado">
              <Select name="state" defaultValue={fair.state || 'Planeada'}>
                {FAIR_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Responsável">
              <Input name="responsible" defaultValue={fair.responsible || ''} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início Montagem">
              <Input type="date" name="buildStart" defaultValue={String(fair.buildStart || '').slice(0, 10)} />
            </Field>
            <Field label="Fim Montagem">
              <Input type="date" name="buildEnd" defaultValue={String(fair.buildEnd || '').slice(0, 10)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início Evento">
              <Input type="date" name="eventStart" defaultValue={String(fair.eventStart || '').slice(0, 10)} />
            </Field>
            <Field label="Fim Evento">
              <Input type="date" name="eventEnd" defaultValue={String(fair.eventEnd || '').slice(0, 10)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início Desmontagem">
              <Input type="date" name="dismantleStart" defaultValue={String(fair.dismantleStart || '').slice(0, 10)} />
            </Field>
            <Field label="Fim Desmontagem">
              <Input type="date" name="dismantleEnd" defaultValue={String(fair.dismantleEnd || '').slice(0, 10)} />
            </Field>
          </div>
          <DrawerActions onCancel={onClose} saving={saving} />
        </form>
      </Drawer>

      {/* Add / Edit Project */}
      <Drawer
        open={drawer === 'project'}
        title={editing ? 'Editar Projeto / Stand' : 'Novo Projeto / Stand'}
        subtitle={fair.name}
        onClose={onClose}
      >
        <form
          key={editing?.id || 'new-project'}
          onSubmit={(e) =>
            handleSubmit('project', e, (r) => ({
              ...r,
              fairId: fair.id,
              projectName: r.name,
              clientName: r.client,
              standNumber: r.stand,
              areaM2: r.areaM2 === '' ? null : Number(r.areaM2),
              saleValue: r.saleValue === '' ? null : Number(r.saleValue),
            }))
          }
          className="space-y-3"
        >
          <Field label="Nome do Projeto / Stand" required>
            <Input name="name" required defaultValue={editing?.projectName || editing?.name || ''} placeholder="Ex: Stand Calçado Atlântico 64m²" />
          </Field>
          <Field label="Cliente">
            <Input name="client" defaultValue={editing?.client || editing?.clientName || ''} placeholder="Ex: Calçado Atlântico" />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Pavilhão">
              <Input name="hall" defaultValue={editing?.hall || ''} placeholder="Pav 2" />
            </Field>
            <Field label="Stand">
              <Input name="stand" defaultValue={editing?.stand || editing?.standNumber || ''} placeholder="B14" />
            </Field>
            <Field label="Área (m²)">
              <Input type="number" step="0.5" name="areaM2" min={0} defaultValue={editing?.areaM2 ?? ''} placeholder="64" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor de Venda ao Cliente (€)" hint="Usado para calcular Margem Bruta %">
              <Input type="number" step="0.01" name="saleValue" defaultValue={editing?.saleValue ?? ''} placeholder="Ex: 28500" />
            </Field>
            <Field label="Estado">
              <Select name="status" defaultValue={editing?.status || editing?.state || 'Em produção'}>
                <option value="Orçamentação">Orçamentação</option>
                <option value="Aprovado">Aprovado</option>
                <option value="Em produção">Em produção</option>
                <option value="Concluído">Concluído</option>
              </Select>
            </Field>
          </div>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel={editing ? 'Guardar Alterações' : 'Adicionar Projeto'} />
        </form>
      </Drawer>

      {/* Add Budget */}
      <Drawer open={drawer === 'add-budget'} title="Nova Linha de Orçamento" subtitle={fair.name} onClose={onClose}>
        <form
          onSubmit={(e) =>
            handleSubmit('budget', e, (r) => ({
              ...r,
              fairId: fair.id,
              amount: Number(r.amount || 0),
              planned: Number(r.amount || 0),
            }))
          }
          className="space-y-3"
        >
          <Field label="Rubrica" required>
            <Select name="category" defaultValue="Camiões">
              {BUDGET_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Descrição">
            <Input name="description" placeholder="Ex: Camião TIR 13.6m Ida/Volta" />
          </Field>
          <Field label="Valor Orçamentado (€)" required>
            <Input type="number" step="0.01" name="amount" required placeholder="0.00" />
          </Field>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel="Guardar Orçamento" />
        </form>
      </Drawer>

      {/* Add Cost */}
      <Drawer open={drawer === 'add-cost'} title="Registar Custo / Fatura" subtitle={fair.name} onClose={onClose}>
        <form
          onSubmit={(e) =>
            handleSubmit('cost', e, (r) => ({
              ...r,
              fairId: fair.id,
              amount: Number(r.amount || 0),
            }))
          }
          className="space-y-3"
        >
          <Field label="Rubrica" required>
            <Select name="category" defaultValue="Camiões">
              {BUDGET_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Fornecedor">
            <Input name="supplierName" placeholder="Ex: Transibérica Lda" />
          </Field>
          <Field label="Descrição">
            <Input name="description" placeholder="Ex: Fatura transporte ida" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor (€)" required>
              <Input type="number" step="0.01" name="amount" required placeholder="0.00" />
            </Field>
            <Field label="Nº Fatura">
              <Input name="invoiceNumber" placeholder="FT 2026/001" />
            </Field>
          </div>
          <Field label="Estado">
            <Select name="status" defaultValue="Pendente">
              <option value="Pendente">Pendente</option>
              <option value="Aprovado">Aprovado</option>
              <option value="Pago">Pago</option>
            </Select>
          </Field>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel="Registar Custo" />
        </form>
      </Drawer>

      {/* Add Team Member */}
      <Drawer open={drawer === 'add-team'} title="Adicionar Pessoa à Equipa" subtitle={fair.name} onClose={onClose}>
        <form
          onSubmit={(e) =>
            handleSubmit('fair_team', e, (r) => {
              const found = workers.find((w) => w.id === r.workerId);
              return {
                fairId: fair.id,
                workerId: r.workerId || undefined,
                workerName: found ? found.name : r.workerName,
                role: r.role || found?.role || '',
                phase: r.phase,
                badgeStatus: r.passState,
                passState: r.passState,
              };
            })
          }
          className="space-y-3"
        >
          {workers.length > 0 && (
            <Field label="Selecionar colaborador">
              <Select name="workerId" defaultValue={workers[0]?.id || ''}>
                <option value="">— Outro / escrever abaixo —</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} {w.role ? `(${w.role})` : ''}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Nome (se não selecionado acima)">
            <Input name="workerName" placeholder="Ex: João Mendes" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Função">
              <Input name="role" placeholder="Ex: Carpinteiro" />
            </Field>
            <Field label="Fase">
              <Select name="phase" defaultValue="Montagem">
                <option value="Montagem">Montagem</option>
                <option value="Feira">Feira</option>
                <option value="Desmontagem">Desmontagem</option>
                <option value="Toda a operação">Toda a operação</option>
              </Select>
            </Field>
          </div>
          <Field label="Estado do Passe">
            <Select name="passState" defaultValue="Por pedir">
              {PASS_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel="Adicionar à Equipa" />
        </form>
      </Drawer>

      {/* Add Freight Quote */}
      <Drawer open={drawer === 'freight-quote'} title="Nova Cotação de Frete" subtitle={fair.name} onClose={onClose}>
        <form
          onSubmit={(e) =>
            handleSubmit('fair_transport_doc', e, (r) => ({
              fairId: fair.id,
              docType: 'freight_quote',
              carrier: r.carrier,
              vehicleType: r.vehicleType,
              exportPrice: Number(r.exportPrice || 0),
              importPrice: Number(r.importPrice || 0),
              includesReturn: r.includesReturn === 'on',
              surchargePct: Number(r.surchargePct || 0),
              transitDays: r.transitDays ? Number(r.transitDays) : undefined,
              status: 'Recebida',
              notes: r.notes || '',
            }))
          }
          className="space-y-3"
        >
          <Field label="Transportadora" required>
            <Input name="carrier" required placeholder="Ex: Transibérica Lda" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo de Viatura">
              <Select name="vehicleType" defaultValue="1 FTL (13.6 LDM)">
                <option value="1 FTL (13.6 LDM)">1 FTL (13.6 LDM)</option>
                <option value="Grupagem">Grupagem</option>
              </Select>
            </Field>
            <Field label="Trânsito (dias)">
              <Input type="number" name="transitDays" placeholder="3" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Preço Ida (€)" required>
              <Input type="number" step="0.01" name="exportPrice" required placeholder="3400" />
            </Field>
            <Field label="Preço Volta (€)">
              <Input type="number" step="0.01" name="importPrice" placeholder="3200" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3 items-center">
            <Field label="Sobretaxa combustível (%)">
              <Input type="number" step="0.5" name="surchargePct" defaultValue="0" />
            </Field>
            <label className="flex items-center gap-2 text-[12px] text-zinc-700 pt-5 cursor-pointer">
              <input type="checkbox" name="includesReturn" className="rounded border-zinc-300" />
              Volta incluída no preço da Ida
            </label>
          </div>
          <Field label="Notas / Condições">
            <Textarea name="notes" rows={2} placeholder="Portagens incluídas, 2h descarga grátis…" />
          </Field>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel="Guardar Cotação" />
        </form>
      </Drawer>

      {/* Add / Edit Truck */}
      <Drawer
        open={drawer === 'truck'}
        title={editing ? 'Editar Transporte / Camião' : 'Registar Transporte / Camião'}
        subtitle={fair.name}
        onClose={onClose}
      >
        <form
          key={editing?.id || 'new-truck'}
          onSubmit={(e) =>
            handleSubmit('truck', e, (r) => ({
              ...r,
              fairId: fair.id,
              direction: r.leg === 'volta' ? 'Volta' : 'Ida',
              price: r.price ? Number(r.price) : undefined,
            }))
          }
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Sentido" required>
              <Select name="leg" defaultValue={editing?.leg || (editing?.direction === 'Volta' ? 'volta' : 'ida')}>
                <option value="ida">Exportação (Ida)</option>
                <option value="volta">Importação (Volta)</option>
              </Select>
            </Field>
            <Field label="Estado">
              <Select name="status" defaultValue={editing?.status || 'Confirmado'}>
                <option value="Em cotação">Em cotação</option>
                <option value="Adjudicado">Adjudicado</option>
                <option value="Confirmado">Confirmado</option>
                <option value="Em trânsito">Em trânsito</option>
                <option value="Entregue">Entregue</option>
              </Select>
            </Field>
          </div>
          <Field label="Transportadora" required>
            <Input name="carrier" required defaultValue={editing?.carrier || editing?.supplierName || ''} placeholder="Ex: Transibérica Lda" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Matrícula">
              <Input name="plate" defaultValue={editing?.plate || ''} placeholder="Ex: 44-TR-82" />
            </Field>
            <Field label="Valor (€)">
              <Input type="number" step="0.01" name="price" defaultValue={editing?.price || ''} placeholder="3400" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data de Carga">
              <Input type="date" name="loadingDate" defaultValue={String(editing?.loadingDate || '').slice(0, 10)} />
            </Field>
            <Field label="Data de Descarga">
              <Input type="date" name="arrivalDate" defaultValue={String(editing?.arrivalDate || '').slice(0, 10)} />
            </Field>
          </div>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel={editing ? 'Guardar Alterações' : 'Guardar Transporte'} />
        </form>
      </Drawer>

      {/* Add / Edit Travel */}
      <Drawer
        open={drawer === 'travel'}
        title={editing ? 'Editar Viagem' : 'Nova Viagem'}
        subtitle={fair.name}
        onClose={onClose}
      >
        <form
          key={editing?.id || 'new-travel'}
          onSubmit={(e) =>
            handleSubmit('travel', e, (r) => ({
              ...r,
              fairId: fair.id,
              workerIds: r.workerId === undefined ? undefined : r.workerId
                ? [...new Set([r.workerId, ...(editing?.workerIds || []).slice(1)])]
                : [],
              date: r.departureDate,
            }))
          }
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Meio de Transporte">
              <Select name="type" defaultValue={editing?.type || 'Avião'}>
                <option value="Avião">Avião</option>
                <option value="Comboio">Comboio</option>
                <option value="Carrinha / Carro">Carrinha / Carro</option>
                <option value="Transfer">Transfer</option>
              </Select>
            </Field>
            <Field label="Estado">
              <Select name="status" defaultValue={editing?.status || 'Confirmado'}>
                <option value="Em cotação">Em cotação</option>
                <option value="Confirmado">Confirmado</option>
                <option value="Emitido">Emitido</option>
              </Select>
            </Field>
          </div>
          {workers.length > 0 && (
            <Field label="Colaborador">
              <Select name="workerId" defaultValue={editing?.workerId || editing?.workerIds?.[0] || ''}>
                <option value="">— Toda a equipa / Geral —</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Origem" required>
              <Input name="origin" required defaultValue={editing?.origin || ''} placeholder="Ex: OPO" />
            </Field>
            <Field label="Destino" required>
              <Input name="destination" required defaultValue={editing?.destination || ''} placeholder="Ex: MXP" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data">
              <Input type="date" name="departureDate" defaultValue={String(editing?.departureDate || editing?.date || '').slice(0, 10)} />
            </Field>
            <Field label="Ref. Reserva">
              <Input name="bookingRef" defaultValue={editing?.bookingRef || ''} placeholder="Ex: TP824X" />
            </Field>
          </div>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel={editing ? 'Guardar Alterações' : 'Guardar Viagem'} />
        </form>
      </Drawer>

      {/* Add / Edit Accommodation */}
      <Drawer
        open={drawer === 'accommodation'}
        title={editing ? 'Editar Alojamento' : 'Novo Alojamento'}
        subtitle={fair.name}
        onClose={onClose}
      >
        <form
          key={editing?.id || 'new-acc'}
          onSubmit={(e) =>
            handleSubmit('accommodation', e, (r, fd) => ({
              name: r.name,
              hotel: r.name,
              checkIn: r.checkIn,
              checkOut: r.checkOut,
              status: r.status,
              notes: r.notes,
              fairId: fair.id,
              workerIds: fd.getAll('workerIds'),
            }))
          }
          className="space-y-3"
        >
          <Field label="Hotel / Apartamento" required>
            <Input name="name" required defaultValue={editing?.name || editing?.hotel || ''} placeholder="Ex: Hotel Lago Garda" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Check-in">
              <Input type="date" name="checkIn" defaultValue={String(editing?.checkIn || '').slice(0, 10)} />
            </Field>
            <Field label="Check-out">
              <Input type="date" name="checkOut" defaultValue={String(editing?.checkOut || '').slice(0, 10)} />
            </Field>
          </div>
          <Field label="Estado">
            <Select name="status" defaultValue={editing?.status || 'Confirmado'}>
              <option value="Por reservar">Por reservar</option>
              <option value="Confirmado">Confirmado</option>
              <option value="Pago">Pago</option>
            </Select>
          </Field>
          {workers.length > 0 && (
            <div>
              <span className="text-[12px] text-zinc-600 font-medium">Hóspedes atribuídos</span>
              <div className="mt-1.5 max-h-36 overflow-y-auto border border-zinc-200 rounded-md p-2 space-y-1">
                {workers.map((w) => (
                  <label key={w.id} className="flex items-center gap-2 text-[12px] text-zinc-700 cursor-pointer">
                    <input
                      type="checkbox"
                      name="workerIds"
                      value={w.id}
                      defaultChecked={(editing?.workerIds || []).includes(w.id)}
                    />
                    <span>{w.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <Field label="Notas / Quartos">
            <Textarea name="notes" rows={2} defaultValue={editing?.notes || ''} placeholder="Ex: Quarto 201 Twin (Ricardo + Tiago)…" />
          </Field>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel={editing ? 'Guardar Alterações' : 'Guardar Alojamento'} />
        </form>
      </Drawer>

      {/* Agency & Individual Itineraries Drawer */}
      <Drawer
        open={drawer === 'agency-itineraries'}
        title="Agência de Viagens & Itinerários"
        subtitle={fair.name}
        onClose={onClose}
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-zinc-900">Lista Nominal para Agência</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(buildAgencyListText(fair, people, workers));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-900 text-white text-[11.5px] font-medium hover:bg-zinc-800 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copiado!' : 'Copiar Lista'}
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-zinc-50 border border-zinc-200 text-[11.5px] text-zinc-700 whitespace-pre-wrap font-sans leading-relaxed">
              {buildAgencyListText(fair, people, workers)}
            </pre>
          </div>

          <div className="space-y-2">
            <div className="text-[12px] font-semibold text-zinc-900">Itinerários Individuais (WhatsApp)</div>
            {!people.length ? (
              <div className="text-[12px] text-zinc-400">Sem pessoas atribuídas a esta feira.</div>
            ) : (
              <div className="divide-y divide-zinc-100 border border-zinc-200/80 rounded-lg overflow-hidden">
                {people.map((p) => {
                  const txt = buildWorkerItineraryText(fair, p);
                  return (
                    <div key={p.workerId} className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white">
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-medium text-zinc-900 truncate">{p.nome}</div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          {p.alojamento?.hotel || 'Sem hotel'} · Passe: {p.passe || 'Por pedir'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => navigator.clipboard?.writeText(txt)}
                          className="px-2 py-1 rounded border border-zinc-200 text-[11px] text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                        >
                          Copiar
                        </button>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(txt)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-medium hover:bg-emerald-700"
                        >
                          WhatsApp
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </Drawer>

      {/* WhatsApp Briefing Drawer */}
      <Drawer open={drawer === 'whatsapp'} title="Briefing WhatsApp da Feira" subtitle={fair.name} onClose={onClose}>
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(whatsappText);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 text-white text-[12px] font-medium hover:bg-zinc-800 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado!' : 'Copiar Briefing'}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-[12px] font-medium hover:bg-emerald-700"
            >
              Abrir WhatsApp
            </a>
          </div>
          <pre className="p-3.5 rounded-lg bg-zinc-50 border border-zinc-200 text-[12px] text-zinc-800 whitespace-pre-wrap font-sans leading-relaxed">
            {whatsappText}
          </pre>
        </div>
      </Drawer>

      {/* Rooming List Drawer */}
      <Drawer open={drawer === 'rooming-list'} title="Rooming List" subtitle={fair.name} onClose={onClose}>
        {!accommodations.length ? (
          <div className="text-[12.5px] text-zinc-400 py-6">Sem alojamentos registados nesta feira.</div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={copyRooming}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 text-white text-[12px] font-medium hover:bg-zinc-800 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copiado!' : 'Copiar para Email / WhatsApp'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 text-zinc-700 text-[12px] hover:bg-zinc-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir
              </button>
            </div>
            <pre className="p-3.5 rounded-lg bg-zinc-50 border border-zinc-200 text-[12px] text-zinc-800 whitespace-pre-wrap font-sans leading-relaxed">
              {roomingText}
            </pre>
          </div>
        )}
      </Drawer>

      {/* Add Task */}
      <Drawer open={drawer === 'add-task'} title="Nova Tarefa / Requisito" subtitle={fair.name} onClose={onClose}>
        <form
          onSubmit={(e) =>
            handleSubmit('task', e, (r) => ({
              ...r,
              fairId: fair.id,
              state: 'Por fazer',
            }))
          }
          className="space-y-3"
        >
          <Field label="Título" required>
            <Input name="title" required placeholder="Ex: Confirmar ligação elétrica 32A" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Prazo">
              <Input type="date" name="due" />
            </Field>
            <Field label="Prioridade">
              <Select name="priority" defaultValue="Normal">
                <option value="Baixa">Baixa</option>
                <option value="Normal">Normal</option>
                <option value="Alta">Alta</option>
              </Select>
            </Field>
          </div>
          <Field label="Notas">
            <Textarea name="notes" rows={3} />
          </Field>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel="Adicionar Tarefa" />
        </form>
      </Drawer>

      {/* Add / Edit Occurrence */}
      <Drawer
        open={drawer === 'occurrence'}
        title={editing ? 'Editar Ocorrência' : 'Registar Ocorrência'}
        subtitle={fair.name}
        onClose={onClose}
      >
        <form
          key={editing?.id || 'new-occ'}
          onSubmit={(e) =>
            handleSubmit('occurrence', e, (r) => ({
              ...r,
              fairId: fair.id,
            }))
          }
          className="space-y-3"
        >
          <Field label="Descrição da Ocorrência" required>
            <Input name="title" required defaultValue={editing?.title || editing?.description || ''} placeholder="Ex: Atraso na descarga do camião" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Gravidade">
              <Select name="severity" defaultValue={editing?.severity || 'Média'}>
                <option value="Baixa">Baixa</option>
                <option value="Média">Média</option>
                <option value="Crítica">Crítica</option>
              </Select>
            </Field>
            <Field label="Estado">
              <Select name="status" defaultValue={editing?.status || 'Aberta'}>
                <option value="Aberta">Aberta</option>
                <option value="Em curso">Em curso</option>
                <option value="Resolvida">Resolvida</option>
              </Select>
            </Field>
          </div>
          <Field label="Detalhes / Ação tomada">
            <Textarea name="notes" rows={3} defaultValue={editing?.notes || ''} />
          </Field>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel={editing ? 'Guardar Alterações' : 'Registar Ocorrência'} />
        </form>
      </Drawer>
    </>
  );
}
