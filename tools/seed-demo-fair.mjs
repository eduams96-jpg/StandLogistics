import { upsertRecord, listRecords } from '../app/db.mjs';

console.log('A configurar dados de demonstração...');

upsertRecord(
  'app_config',
  {
    id: 'main',
    companyName: 'Stand Logistics',
    defaultInternalCompany: 'Stand Logistics',
    country: 'Portugal',
    currency: 'EUR',
    onboardingCompleted: true,
  },
  'system',
);

const w1 = upsertRecord(
  'worker',
  {
    id: 'w_manuel',
    name: 'Manuel Antunes',
    role: 'Chefe de Montagem',
    company: 'Stand Logistics',
    phone: '+351 912 345 678',
    email: 'm.antunes@standlogistics.pt',
    ccNumber: '12345678 9 ZZ0',
    ccExpiry: '2029-05-15',
    archived: false,
  },
  'system',
);

const w2 = upsertRecord(
  'worker',
  {
    id: 'w_rui',
    name: 'Rui Ferreira',
    role: 'Carpinteiro Especialista',
    company: 'Stand Logistics',
    phone: '+351 923 456 789',
    email: 'r.ferreira@standlogistics.pt',
    ccNumber: '23456789 1 ZZ2',
    ccExpiry: '2028-09-20',
    archived: false,
  },
  'system',
);

const w3 = upsertRecord(
  'worker',
  {
    id: 'w_tiago',
    name: 'Tiago Santos',
    role: 'Eletricista / Audiovisuais',
    company: 'Stand Logistics',
    phone: '+351 934 567 890',
    email: 't.santos@standlogistics.pt',
    ccNumber: '34567890 2 ZZ4',
    ccExpiry: '2030-01-10',
    archived: false,
  },
  'system',
);

const w4 = upsertRecord(
  'worker',
  {
    id: 'w_joao',
    name: 'João Pedro Martins',
    role: 'Montador de Estruturas',
    company: 'Parceiro Norte',
    phone: '+351 965 432 109',
    passportNumber: 'P876543',
    passportExpiry: '2029-11-30',
    archived: false,
  },
  'system',
);

const fair = upsertRecord(
  'fair',
  {
    id: 'fair_batimat_2027',
    name: 'Batimat Paris 2027',
    city: 'Paris',
    country: 'França',
    venue: 'Paris Expo Porte de Versailles',
    address: '1 Place de la Porte de Versailles, 75015 Paris, França',
    state: 'Em preparação',
    anticipationStart: '2027-10-01T08:00',
    anticipationEnd: '2027-10-01T20:00',
    buildStart: '2027-10-02T08:00',
    buildEnd: '2027-10-04T19:00',
    eventStart: '2027-10-05T09:00',
    eventEnd: '2027-10-08T18:00',
    dismantleStart: '2027-10-08T19:00',
    dismantleEnd: '2027-10-09T22:00',
    isClosed: false,
  },
  'system',
);

upsertRecord(
  'project',
  {
    id: 'proj_cortizo',
    fairId: fair.id,
    projectName: 'Stand Cortizo',
    client: 'Cortizo Aluminios',
    hall: 'Pavilhão 1',
    stand: 'Stand G42',
    notes: 'Estrutura suspensa de 120m2 com mezanino técnico',
  },
  'system',
);

upsertRecord(
  'project',
  {
    id: 'proj_vicaima',
    fairId: fair.id,
    projectName: 'Stand Vicaima',
    client: 'Vicaima Portas',
    hall: 'Pavilhão 3',
    stand: 'Stand D18',
    notes: 'Stand de 80m2 em carpintaria lacada branca',
  },
  'system',
);

const workers = [w1, w2, w3, w4];
for (const w of workers) {
  upsertRecord(
    'fair_team',
    {
      id: `team_${fair.id}_${w.id}`,
      fairId: fair.id,
      workerId: w.id,
      role: w.id === w1.id ? 'Chefe de Montagem & Responsável' : w.role,
    },
    'system',
  );
}

const wids = workers.map((w) => w.id);

upsertRecord(
  'travel',
  {
    id: 'trv_ida',
    fairId: fair.id,
    type: 'Voo Ida',
    date: '2027-10-01',
    time: '06:40',
    company: 'TAP Air Portugal',
    flightNumber: 'Voo TP432',
    ticket: 'Localizador TAP: XK99LQ',
    origin: 'Porto (OPO)',
    destination: 'Paris Orly (ORY)',
    workerIds: wids,
  },
  'system',
);

upsertRecord(
  'travel',
  {
    id: 'trv_volta',
    fairId: fair.id,
    type: 'Voo Regresso',
    date: '2027-10-10',
    time: '18:15',
    company: 'TAP Air Portugal',
    flightNumber: 'Voo TP439',
    ticket: 'Localizador TAP: XK99LQ',
    origin: 'Paris Orly (ORY)',
    destination: 'Porto (OPO)',
    workerIds: wids,
  },
  'system',
);

upsertRecord(
  'truck',
  {
    id: 'trk_iveco',
    fairId: fair.id,
    company: 'Furgão Oficina 01',
    type: 'Furgão Iveco Daily 35S18',
    plate: '98-ZZ-45',
    driver: 'Rui Ferreira',
    date: '2027-09-30',
    time: '06:00',
    notes: 'Transporte de ferramentas, escadas e materiais de apoio',
  },
  'system',
);

upsertRecord(
  'accommodation',
  {
    id: 'acc_mercure',
    fairId: fair.id,
    hotel: 'Mercure Paris Porte de Versailles Expo',
    address: '36-38 Rue du Moulin, 92170 Vanves, Paris, França',
    phone: '+33 1 46 48 55 55',
    checkin: '2027-10-01',
    checkout: '2027-10-10',
    bookingRef: 'MERC-PAR-2027-891',
    workerIds: wids,
    rooms: [
      { id: 'q1', type: 'TWIN', label: 'Quarto 102', workerIds: [w1.id, w2.id] },
      { id: 'q2', type: 'TWIN', label: 'Quarto 104', workerIds: [w3.id, w4.id] },
    ],
  },
  'system',
);

upsertRecord(
  'contact',
  {
    id: 'ct_apoio',
    fairId: fair.id,
    name: 'Marc Lefebvre',
    role: 'Gabinete de Apoio ao Expositor',
    company: 'Viparis Porte de Versailles',
    phone: '+33 1 40 68 22 22',
    email: 'support.exposants@viparis.com',
  },
  'system',
);

upsertRecord(
  'contact',
  {
    id: 'ct_seguranca',
    fairId: fair.id,
    name: 'Segurança Central do Recinto',
    role: 'Posto de Controlo de Acessos',
    company: 'Paris Expo',
    phone: '+33 1 40 68 11 18',
  },
  'system',
);

console.log('Demonstração criada com sucesso!');
