import assert from 'node:assert/strict';
import { buildFieldDayModel, formatFieldDayWhatsAppSummary } from '../public/modules/field-lead-dashboard.js';

const mockFair = {
  id: 'f_1',
  name: 'Construmat 2026',
  venue: 'Fira Barcelona Gran Via',
  city: 'Barcelona',
};

const mockTrucks = [
  {
    id: 't_1',
    company: 'TIR Ibérica',
    plate: 'AA-11-BB',
    driver: 'Manuel Silva',
    driverPhone: '912345678',
    date: '2026-05-18',
    time: '08:00',
  },
];

const mockTransportDocs = [
  {
    id: 's_1',
    docType: 'slot_cais',
    gate: 'Portão 3',
    dock: 'Cais Pavilhão 2',
    bookingRef: 'SLOT-998',
    date: '2026-05-18',
    timeSlot: '08:00 - 10:00',
  },
  {
    id: 'h_1',
    docType: 'handling_empilhador',
    tonnage: '3.5t (Padrão)',
    startTime: '08:30',
    supplierName: 'Fira Handling',
    date: '2026-05-18',
  },
];

const mockWorkers = [
  { id: 'w_1', name: 'Carlos Antunes', role: 'Chefe de Montagem', phone: '934567890' },
  { id: 'w_2', name: 'Rui Pereira', role: 'Montador Stand', phone: '923456781' },
];

const mockTeam = [
  { id: 'tm_1', workerId: 'w_1', role: 'Chefe de Equipa' },
  { id: 'tm_2', workerId: 'w_2', role: 'Montador' },
];

const mockChecklist = [
  { id: 'c_1', title: 'Malas de Ferramentas Verificadas', stage: 'Montagem', checked: true },
  { id: 'c_2', title: 'Conferir Ponto Elétrico Pavilhão', stage: 'Montagem', checked: false },
];

const mockProjects = [
  { id: 'p_1', name: 'Stand Revigrés', hall: 'Hall 2', stand: 'D45', client: 'Revigrés SA' },
];

const model = buildFieldDayModel({
  fair: mockFair,
  trucks: mockTrucks,
  transportDocs: mockTransportDocs,
  team: mockTeam,
  workers: mockWorkers,
  checklist: mockChecklist,
  projects: mockProjects,
  selectedDate: '2026-05-18',
});

assert.equal(model.trucks.length, 1);
assert.equal(model.slots.length, 1);
assert.equal(model.handling.length, 1);
assert.equal(model.team.length, 2);
assert.ok(model.team[0].isLead, 'O líder deve aparecer em destaque no topo da equipa');
assert.equal(model.completedChecklistCount, 1);
assert.equal(model.pendingChecklistCount, 1);

const waText = formatFieldDayWhatsAppSummary({ fair: mockFair, model });
assert.ok(waText.includes('RESUMO OPERACIONAL DO DIA'));
assert.ok(waText.includes('AA-11-BB'));
assert.ok(waText.includes('Portão 3'));
assert.ok(waText.includes('Fira Handling'));
assert.ok(waText.includes('1/2 itens conferidos'));

console.log('field-lead-dashboard-smoke: OK');
