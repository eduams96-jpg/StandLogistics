import { s } from './record-helpers.mjs';
import { issue } from './intelligence-helpers.mjs';

export function checkFairsAndProjects(c, issues) {
  const { fairs, projects, fm } = c;
  for (const f of fairs.filter((x) => !x.archived)) {
    if (!s(f.name))
      issue(
        issues,
        'critical',
        'fair-no-name',
        'fair',
        f.id,
        'Feira sem nome',
        'Indica um nome para identificar a operação.',
        { fairId: f.id },
      );
    if (!f.eventStart)
      issue(
        issues,
        'high',
        'fair-no-event-start',
        'fair',
        f.id,
        `${f.name || 'Feira'} · início da Feira em falta`,
        'A data do evento é usada no planeamento, alertas e análises.',
        { fairId: f.id },
      );
    if (!s(f.city) || !s(f.country))
      issue(
        issues,
        'medium',
        'fair-location-incomplete',
        'fair',
        f.id,
        `${f.name || 'Feira'} · localização incompleta`,
        `${!f.city ? 'Cidade em falta. ' : ''}${!f.country ? 'País em falta.' : ''}`.trim(),
        { fairId: f.id },
      );
    const pairs = [
      ['Antecipação', f.anticipationStart, f.anticipationEnd],
      ['Montagem', f.buildStart, f.buildEnd],
      ['Feira', f.eventStart, f.eventEnd],
      ['Desmontagem', f.dismantleStart, f.dismantleEnd],
    ];
    for (const [label, a, z] of pairs)
      if (a && z && String(z) < String(a))
        issue(
          issues,
          'high',
          'fair-date-range',
          'fair',
          f.id,
          `${f.name || 'Feira'} · datas ${label.toLowerCase()} inválidas`,
          `${label}: ${a} → ${z}.`,
          { fairId: f.id },
        );
  }
  for (const p of projects.filter((x) => !x.archived)) {
    if (!s(p.projectName || p.name))
      issue(
        issues,
        'high',
        'project-no-name',
        'project',
        p.id,
        'Projeto sem nome',
        'Indica o nome do Stand/Projeto.',
        { fairId: p.fairId || '' },
      );
    if (!p.fairId || !fm.has(String(p.fairId)))
      issue(
        issues,
        'critical',
        'project-no-fair',
        'project',
        p.id,
        `${p.projectName || p.name || 'Projeto'} · Feira inválida`,
        'O projeto não está ligado a uma Feira existente.',
        { fairId: p.fairId || '' },
      );
    if (!s(p.client))
      issue(
        issues,
        'low',
        'project-no-client',
        'project',
        p.id,
        `${p.projectName || p.name || 'Projeto'} · cliente em falta`,
        'Preencher o cliente melhora pesquisa, relatórios e dossiers.',
        { fairId: p.fairId || '' },
      );
  }
}
