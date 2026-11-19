// Bloco "Por feira" no topo dos Transportes: estado da ida e da volta, camiões sem matrícula e avisos.
import { renderAreaBlock, countCell, dayMonth } from './block.js';

const TARGETS = {
  fair: { fase: 'preparar' },
  ida: { fase: 'preparar', seccao: 'fairSecTransport' },
  volta: { fase: 'fechar', seccao: 'fairSecTransport' },
  transport: { fase: 'preparar', seccao: 'fairSecTransport' },
};

const pl = (n, s, p) => `${n} ${n === 1 ? s : p}`;

function legCell(leg = {}, perna, esc) {
  const label = perna === 'volta' ? 'recolha' : 'carga';
  const text = `${leg.texto || '—'}${leg.aplicavel && leg.data ? ` · ${label} ${dayMonth(leg.data)}` : ''}`;
  const inner = leg.aplicavel
    ? `<button type="button" class="area-overview-link" data-area-go="${perna}">${esc(text)}</button>`
    : esc(text);
  return `<td data-col="${perna}">${inner}</td>`;
}

export function warningsText(t = {}) {
  const n = Number(t.danosAbertos) || 0;
  const xs = [t.custoADobrar ? 'Custo a dobrar' : '', n ? pl(n, 'dano em aberto', 'danos em aberto') : ''];
  return xs.filter(Boolean).join(' · ');
}

function row(f, esc) {
  const t = f.transport || {};
  const avisos = warningsText(t);
  const avisosCell = avisos
    ? `<button type="button" class="area-overview-link" data-area-go="transport">${esc(avisos)}</button>`
    : '—';
  return (
    `<tr data-area-fair="${esc(f.id)}">` +
    `<td data-col="fair"><button type="button" class="area-overview-link" data-area-go="fair">${esc(f.name)}</button></td>` +
    legCell(t.ida, 'ida', esc) +
    legCell(t.volta, 'volta', esc) +
    countCell('semMatricula', t.semMatricula, 'transport') +
    `<td data-col="avisos">${avisosCell}</td></tr>`
  );
}

export function renderTransportOverview(host, ctx, { selectedFairId } = {}) {
  return renderAreaBlock(host, ctx, {
    area: 'fleet',
    selectId: 'transportFairSelect',
    selectedFairId,
    head: '<th>Feira</th><th>Ida</th><th>Volta</th><th class="num">Sem matrícula</th><th>Avisos</th>',
    row,
    targets: TARGETS,
  });
}
