import assert from 'node:assert/strict';
import { formatFreightQuoteWhatsAppText } from '../public/modules/transport/quote-form.js';
import {
  FREIGHT_VEHICLE_TYPES,
  FREIGHT_QUOTE_STATUSES,
  buildFreightQuotesModel,
} from '../public/modules/transport/quotes.js';

// 1. Constantes
assert.ok(FREIGHT_VEHICLE_TYPES.some((v) => v.includes('13.6 LDM') || v.includes('Grupagem')));
assert.ok(FREIGHT_QUOTE_STATUSES.includes('Adjudicada'));

// 2. Modelo de Comparação de Cotações
const mockFair = {
  id: 'f_1',
  name: 'EquipHotel Paris 2026',
  city: 'Paris',
  country: 'França',
  venue: 'Paris Expo Porte de Versailles',
};

const mockDocs = [
  {
    id: 'q_1',
    docType: 'freight_quote',
    carrier: 'Luís Simões',
    vehicleType: 'Semi-reboque TIR Padrão (13.60m)',
    route: 'Porto → Paris → Porto',
    priceBase: 2600,
    tollsIncluded: true,
    transitDays: 2,
    freeWaitingHours: 2,
    waitingHourCost: 45,
    status: 'Recebida',
  },
  {
    id: 'q_2',
    docType: 'freight_quote',
    carrier: 'TransIbérica Logistics',
    vehicleType: 'Semi-reboque TIR Mega (13.60m)',
    route: 'Porto → Paris → Porto',
    priceBase: 2450,
    tollsIncluded: true,
    transitDays: 3,
    freeWaitingHours: 3,
    waitingHourCost: 40,
    status: 'Adjudicada',
    actualExtraCosts: 90, // 2 horas de espera extra
  },
  {
    id: 'q_3',
    docType: 'freight_quote',
    carrier: 'Express Cargo Europe',
    vehicleType: 'Carrinha 3.5t Dedicada',
    route: 'Porto → Paris',
    priceBase: 1850,
    tollsIncluded: false,
    transitDays: 1,
    status: 'Recusada',
  },
];

const mockBudget = [
  { id: 'b_1', category: 'Transporte & Camiões', description: 'Frete TIR Paris', amount: 2800 },
];

const model = buildFreightQuotesModel({
  transportDocs: mockDocs,
  fair: mockFair,
  budget: mockBudget,
});

assert.equal(model.totalQuotes, 3);
assert.equal(model.minPrice, 1850);
assert.equal(model.minTransit, 1);
assert.ok(model.awardedQuote);
assert.equal(model.awardedQuote.carrier, 'TransIbérica Logistics');
assert.equal(model.awardedCost, 2450 + 90); // 2540
assert.equal(model.transportBudget, 2800);

// 2b. Desempate por maior LDM a preço igual (8 LDM vence 7 LDM)
const tieModel = buildFreightQuotesModel({
  transportDocs: [
    {
      id: 'q7',
      docType: 'freight_quote',
      carrier: 'Trans 7',
      vehicleType: 'Grupagem',
      ldm: 7,
      priceBase: 1500,
      status: 'Recebida',
    },
    {
      id: 'q8',
      docType: 'freight_quote',
      carrier: 'Trans 8',
      vehicleType: 'Grupagem',
      ldm: 8,
      priceBase: 1500,
      status: 'Recebida',
    },
  ],
  fair: mockFair,
});
assert.equal(tieModel.bestQuoteId, 'q8');
assert.equal(tieModel.quotes.find((q) => q.id === 'q8').pricePerLdm, 187.5);

// 3. Formatação WhatsApp
const waText = formatFreightQuoteWhatsAppText({ fair: mockFair, quote: model.awardedQuote });
assert.ok(waText.includes('CONFIRMAÇÃO DE ADJUDICAÇÃO DE TRANSPORTE'));
assert.ok(waText.includes('TransIbérica Logistics'));
assert.ok(waText.includes('EquipHotel Paris 2026'));
assert.ok(waText.includes('Porto → Paris → Porto'));

console.log('freight-quotes-smoke: OK');
