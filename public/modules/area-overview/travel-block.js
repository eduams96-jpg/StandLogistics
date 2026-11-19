// Bloco "Por feira" no topo das Viagens: pessoas e faltas de viagem/alojamento por feira ativa.
import { renderAreaBlock, countCell, dayMonth } from './block.js';

const COLS = [
  ['pessoas', 'Pessoas'],
  ['semIda', 'Sem ida'],
  ['semVolta', 'Sem volta'],
  ['semAlojamento', 'Sem alojamento'],
  ['semQuarto', 'Sem quarto'],
];

const TARGETS = {
  fair: { fase: 'preparar' },
  team: { fase: 'preparar', seccao: 'fairSecTeam' },
};

// 10–20/03 no mesmo mês; 28/02–03/03 entre meses.
export function datesText(start, end) {
  if (!start) return '';
  if (!end || end === start) return dayMonth(start);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${start.slice(8, 10)}–${dayMonth(end)}`;
  return `${dayMonth(start)}–${dayMonth(end)}`;
}

function row(f, esc) {
  const p = f.people || {};
  return (
    `<tr data-area-fair="${esc(f.id)}">` +
    `<td data-col="fair"><button type="button" class="area-overview-link" data-area-go="fair">${esc(f.name)}</button></td>` +
    `<td data-col="datas">${esc(datesText(f.start, f.end))}</td>` +
    COLS.map(([k]) => countCell(k, p[k], 'team')).join('') +
    '</tr>'
  );
}

export function renderTravelOverview(host, ctx, { selectedFairId } = {}) {
  const head = `<th>Feira</th><th>Datas</th>${COLS.map(([, label]) => `<th class="num">${label}</th>`).join('')}`;
  return renderAreaBlock(host, ctx, {
    area: 'travel',
    selectId: 'travelFair',
    selectedFairId,
    head,
    row,
    targets: TARGETS,
  });
}

// Topo da página Viagens (movido do travel-ui.js), com o lugar do bloco "Por feira".
export const travelHead = (canEdit) =>
  '<div class="page-head"><div><h3>Viagens</h3><p>Voos, rent-a-car e estado individual por trabalhador.</p></div>' +
  `${canEdit ? '<button class="btn primary" id="newTravel">+ Viagem</button>' : ''}</div>` +
  '<div id="areaOverviewHost"></div>';
