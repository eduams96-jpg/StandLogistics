export const DATA_TABS = [
  {
    id: 'inbox',
    label: 'Caixa de Entrada',
    icon: '◈',
    description: 'O que merece atenção nos dados e os próximos passos mais úteis.',
  },
  {
    id: 'quality',
    label: 'Qualidade',
    icon: '✓',
    description: 'Duplicados, campos incompletos, relações e problemas de integridade.',
  },
  {
    id: 'import',
    label: 'Importar',
    icon: '↑',
    description: 'Entrada assistida de listas CSV e Excel com preview e mapeamento.',
  },
  {
    id: 'files',
    label: 'Ficheiros',
    icon: '▣',
    description: 'Central de anexos, categorias e documentação física.',
  },
  {
    id: 'migration',
    label: 'Migração',
    icon: '↔',
    description: 'Ferramentas avançadas para migrar e auditar bases antigas.',
  },
];

export const DATA_ROUTE_TO_TAB = {
  datahealth: 'quality',
  imports: 'import',
  files: 'files',
  migration: 'migration',
};

export function dataTabMeta(id) {
  return DATA_TABS.find((x) => x.id === id) || DATA_TABS[0];
}
export function validDataTab(id) {
  return DATA_TABS.some((x) => x.id === id);
}
export function dataTabFromRoute(page) {
  return DATA_ROUTE_TO_TAB[page] || null;
}

export function dataAreaShell(active) {
  const meta = dataTabMeta(active);
  return `<section class="data-area-head">
    <div class="data-area-title"><span>Centro de Dados</span><h3>${meta.label}</h3><p>${meta.description}</p></div>
    <div id="dataContextActions" class="data-context-actions"></div>
  </section>
  <nav class="data-tabs" aria-label="Secções de Dados">
    ${DATA_TABS.map(
      (x) => `<button type="button" data-data-tab="${x.id}"
      class="${x.id === meta.id ? 'active' : ''}"
      ${x.id === meta.id ? 'aria-current="page"' : ''}><i>${x.icon}</i><span>${x.label}</span></button>`,
    ).join('')}
  </nav>`;
}
