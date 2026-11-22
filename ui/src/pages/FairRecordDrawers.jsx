import { Drawer } from '../components/Drawer.jsx';
import { Field, Input, Select, Textarea, DrawerActions } from '../components/FormFields.jsx';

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

export function FairRecordDrawers({ drawer, fair, workers = [], saving, onClose, onSaveFair, onCreateRecord }) {
  async function handleSubmit(type, e, transform) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const raw = Object.fromEntries(fd.entries());
    const payload = transform ? transform(raw) : raw;
    await onCreateRecord(type, payload);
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

      {/* Add Project */}
      <Drawer open={drawer === 'add-project'} title="Novo Projeto / Stand" subtitle={fair.name} onClose={onClose}>
        <form
          onSubmit={(e) =>
            handleSubmit('project', e, (r) => ({
              ...r,
              fairId: fair.id,
              areaM2: r.areaM2 ? Number(r.areaM2) : undefined,
            }))
          }
          className="space-y-3"
        >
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
          <Field label="Estado">
            <Select name="status" defaultValue="Em produção">
              <option value="Orçamentação">Orçamentação</option>
              <option value="Aprovado">Aprovado</option>
              <option value="Em produção">Em produção</option>
              <option value="Concluído">Concluído</option>
            </Select>
          </Field>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel="Adicionar Projeto" />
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

      {/* Add Truck / Transport */}
      <Drawer open={drawer === 'add-truck'} title="Registar Transporte / Camião" subtitle={fair.name} onClose={onClose}>
        <form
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
              <Select name="leg" defaultValue="ida">
                <option value="ida">Exportação (Ida)</option>
                <option value="volta">Importação (Volta)</option>
              </Select>
            </Field>
            <Field label="Estado">
              <Select name="status" defaultValue="Confirmado">
                <option value="Em cotação">Em cotação</option>
                <option value="Adjudicado">Adjudicado</option>
                <option value="Confirmado">Confirmado</option>
                <option value="Em trânsito">Em trânsito</option>
                <option value="Entregue">Entregue</option>
              </Select>
            </Field>
          </div>
          <Field label="Transportadora" required>
            <Input name="carrier" required placeholder="Ex: Transibérica Lda" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Matrícula">
              <Input name="plate" placeholder="Ex: 44-TR-82" />
            </Field>
            <Field label="Valor (€)">
              <Input type="number" step="0.01" name="price" placeholder="3400" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data de Carga">
              <Input type="date" name="loadingDate" />
            </Field>
            <Field label="Data de Descarga">
              <Input type="date" name="arrivalDate" />
            </Field>
          </div>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel="Guardar Transporte" />
        </form>
      </Drawer>

      {/* Add Travel */}
      <Drawer open={drawer === 'add-travel'} title="Nova Viagem" subtitle={fair.name} onClose={onClose}>
        <form
          onSubmit={(e) =>
            handleSubmit('travel', e, (r) => ({
              ...r,
              fairId: fair.id,
              workerIds: r.workerId ? [r.workerId] : [],
            }))
          }
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Meio de Transporte">
              <Select name="type" defaultValue="Avião">
                <option value="Avião">Avião</option>
                <option value="Comboio">Comboio</option>
                <option value="Carrinha / Carro">Carrinha / Carro</option>
                <option value="Transfer">Transfer</option>
              </Select>
            </Field>
            <Field label="Estado">
              <Select name="status" defaultValue="Confirmado">
                <option value="Em cotação">Em cotação</option>
                <option value="Confirmado">Confirmado</option>
                <option value="Emitido">Emitido</option>
              </Select>
            </Field>
          </div>
          {workers.length > 0 && (
            <Field label="Colaborador">
              <Select name="workerId" defaultValue="">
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
              <Input name="origin" required placeholder="Ex: OPO" />
            </Field>
            <Field label="Destino" required>
              <Input name="destination" required placeholder="Ex: MXP" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data">
              <Input type="date" name="departureDate" />
            </Field>
            <Field label="Ref. Reserva">
              <Input name="bookingRef" placeholder="Ex: TP824X" />
            </Field>
          </div>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel="Guardar Viagem" />
        </form>
      </Drawer>

      {/* Add Accommodation */}
      <Drawer open={drawer === 'add-accommodation'} title="Novo Alojamento" subtitle={fair.name} onClose={onClose}>
        <form
          onSubmit={(e) =>
            handleSubmit('accommodation', e, (r) => ({
              ...r,
              fairId: fair.id,
            }))
          }
          className="space-y-3"
        >
          <Field label="Hotel / Apartamento" required>
            <Input name="name" required placeholder="Ex: Hotel Lago Garda" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Check-in">
              <Input type="date" name="checkIn" />
            </Field>
            <Field label="Check-out">
              <Input type="date" name="checkOut" />
            </Field>
          </div>
          <Field label="Estado">
            <Select name="status" defaultValue="Confirmado">
              <option value="Por reservar">Por reservar</option>
              <option value="Confirmado">Confirmado</option>
              <option value="Pago">Pago</option>
            </Select>
          </Field>
          <Field label="Notas / Morada">
            <Textarea name="notes" rows={2} placeholder="Morada, código de reserva ou notas de quartos…" />
          </Field>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel="Guardar Alojamento" />
        </form>
      </Drawer>

      {/* Add Task */}
      <Drawer open={drawer === 'add-task'} title="Nova Tarefa / Requisito" subtitle={fair.name} onClose={onClose}>
        <form
          onSubmit={(e) =>
            handleSubmit('task', e, (r) => ({
              ...r,
              fairId: fair.id,
              done: false,
            }))
          }
          className="space-y-3"
        >
          <Field label="Título" required>
            <Input name="title" required placeholder="Ex: Confirmar ligação elétrica 32A" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Prazo">
              <Input type="date" name="dueDate" />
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

      {/* Add Occurrence */}
      <Drawer open={drawer === 'add-occurrence'} title="Registar Ocorrência" subtitle={fair.name} onClose={onClose}>
        <form
          onSubmit={(e) =>
            handleSubmit('occurrence', e, (r) => ({
              ...r,
              fairId: fair.id,
              status: 'Aberta',
            }))
          }
          className="space-y-3"
        >
          <Field label="Descrição da Ocorrência" required>
            <Input name="title" required placeholder="Ex: Atraso na descarga do camião" />
          </Field>
          <Field label="Gravidade">
            <Select name="severity" defaultValue="Média">
              <option value="Baixa">Baixa</option>
              <option value="Média">Média</option>
              <option value="Crítica">Crítica</option>
            </Select>
          </Field>
          <Field label="Detalhes / Ação tomada">
            <Textarea name="notes" rows={3} />
          </Field>
          <DrawerActions onCancel={onClose} saving={saving} submitLabel="Registar Ocorrência" />
        </form>
      </Drawer>
    </>
  );
}
