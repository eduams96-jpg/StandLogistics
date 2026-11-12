// Cobertura: tudo o que os indicadores antigos assinalavam (tests/fixtures/legacy-indicators.json,
// capturado com tools/capture-legacy-indicators.mjs antes do painel novo) continua assinalado pelo
// modelo "O que falta", salvo as diferenças aceites abaixo.
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from './e2e/helpers/server.mjs';
import { apiClient } from './e2e/helpers/session.mjs';
import { seedScenarios } from '../tools/capture-legacy-indicators.mjs';
import { fairStatus } from '../public/modules/fair-status/index.js';
import { localDay } from '../public/modules/fair-status/text.js';

const root = path.resolve(import.meta.dirname, '..');
const legacy = JSON.parse(
  fs.readFileSync(path.join(root, 'tests', 'fixtures', 'legacy-indicators.json'), 'utf8'),
);
const AREA = {
  EQUIPA: 'equipa',
  TRANSPORTES: 'transportes',
  CREDENCIAIS: 'credenciacao',
  VIAGENS: 'viagens',
  ALOJAMENTO: 'alojamento',
  'CAPA & TAREFAS': 'capa',
  ORÇAMENTO: 'orcamento',
  DOCUMENTAÇÃO: 'documentos',
  PRESENÇAS: 'presencas',
  ENCERRAMENTO: 'encerramento',
};
// Diferenças aceites (decididas no desenho do subprojeto 1):
const ACCEPTED = [
  // Presenças só contam a partir da montagem; Encerramento só depois do fim da feira.
  (area, s, d) => area === 'presencas' && !(d.fair.buildStart && s.today >= d.fair.buildStart),
  (area, s, d) => area === 'encerramento' && !(d.fair.eventEnd && s.today > d.fair.eventEnd),
  // Sem equipa, a falta aparece uma vez (em Equipa) e não repetida em Credenciação/Viagens/Alojamento.
  (area, s, d) =>
    ['credenciacao', 'viagens', 'alojamento'].includes(area) && !d.fair_team.some((t) => !t.archived),
];

const fail = (m) => {
  throw Error(m);
};
const today = localDay();
const server = await startServer({ name: 'fair-status-coverage' });
try {
  const api = await apiClient(server);
  const ids = await seedScenarios(api);
  for (const ref of legacy) {
    const data = await api.call(`/fairs/${ids[ref.cenario]}/workspace`);
    const s = fairStatus(data, { today });
    for (const sq of ref.mapa) {
      const area = AREA[sq.area];
      if (!area) fail(`Área antiga desconhecida: ${sq.area}`);
      if (sq.estado === 'ok') continue;
      if (s.areas[area].estado !== 'ok') continue;
      if (ACCEPTED.some((ok) => ok(area, { today }, data))) continue;
      fail(`${ref.cenario}: ${sq.area} estava "${sq.estado}" (${sq.texto}) e o modelo novo diz "ok"`);
    }
    const texts = s.pendencias.map((p) => p.texto);
    for (const item of ref.falta) {
      const n = Number((item.match(/\d+/) || [])[0]);
      const ok = /tarefa/.test(item)
        ? s.pendencias.filter((p) => p.area === 'capa' && !String(p.ref || '').startsWith('def:')).length >= n
        : /bilhete/.test(item)
          ? texts.some((t) => t.startsWith(`${n} bilhete`))
          : /^Capa (\d+)\/(\d+)/.test(item)
            ? s.pendencias.filter((p) => p.area === 'capa').length >=
              Number(item.match(/\/(\d+)/)[1]) - Number(item.match(/Capa (\d+)/)[1])
            : /orçamento ultrapassado/.test(item)
              ? texts.some((t) => t.startsWith('Orçamento ultrapassado em 1650'))
              : fail(`${ref.cenario}: item do resumo sem correspondência conhecida: ${item}`);
      if (!ok) fail(`${ref.cenario}: "${item}" sem pendência correspondente (${JSON.stringify(texts)})`);
    }
  }
  console.log('PASS fair-status-coverage-smoke');
} finally {
  await server.stop();
}
