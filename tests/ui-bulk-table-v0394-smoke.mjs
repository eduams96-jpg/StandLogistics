import {
  selectionCell,
  selectionHead,
  bulkActionBar,
  syncVisibleSelection,
} from '../public/modules/bulk-table.js';
import { fairListTable, projectGroupsHtml, workerListTable } from '../public/modules/list-tables.js';
// Ligação nos ecrãs (seleção em massa em Feiras/Projetos/Trabalhadores): e2e ui-contracts. CSS: css-bundle-smoke.
const selected = new Set(['a', 'b', 'hidden']);
syncVisibleSelection(selected, ['a', 'b', 'c']);
if (selected.has('hidden') || selected.size !== 2) throw new Error('visible selection sync failed');
if (!selectionCell('a', { checked: true, label: 'Selecionar A' }).includes('checked'))
  throw new Error('selection cell failed');
if (!selectionHead({ all: true }).includes('data-bulk-select-all')) throw new Error('selection head failed');
const bar = bulkActionBar({
  count: 2,
  noun: 'Projeto',
  actions: [{ id: 'delete', label: 'Eliminar', tone: 'danger' }],
});
if (!bar.includes('2') || !bar.includes('data-bulk-action="delete"') || !bar.includes('danger'))
  throw new Error('bulk action bar failed');
// v0.50: Projetos passaram a uma lista agrupada por Feira (projectGroupsHtml).
for (const [name, fn] of Object.entries({ fairListTable, projectGroupsHtml, workerListTable }))
  if (typeof fn !== 'function') throw new Error('missing list module ' + name);
console.log('PASS', JSON.stringify({ module: true, listModule: true }));
