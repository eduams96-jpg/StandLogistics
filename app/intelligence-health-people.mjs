import { s, norm } from './record-helpers.mjs';
import { issue } from './intelligence-helpers.mjs';

export function checkWorkersAndDocuments(c, issues) {
  const { workers, docs, wm } = c;
  for (const w of workers.filter((x) => !x.archived)) {
    if (!s(w.name))
      issue(
        issues,
        'critical',
        'worker-no-name',
        'worker',
        w.id,
        'Trabalhador sem nome',
        'O nome é obrigatório para operações e documentação.',
        { workerId: w.id },
      );
    if (!s(w.role))
      issue(
        issues,
        'low',
        'worker-no-role',
        'worker',
        w.id,
        `${w.name || 'Trabalhador'} · função em falta`,
        'A função ajuda no planeamento de equipas.',
        { workerId: w.id },
      );
    if (!s(w.phone) && !s(w.email))
      issue(
        issues,
        'medium',
        'worker-no-contact',
        'worker',
        w.id,
        `${w.name || 'Trabalhador'} · sem contacto`,
        'Regista telefone ou email.',
        { workerId: w.id },
      );
    if (!w.ccNumber && !w.passportNumber)
      issue(
        issues,
        'medium',
        'worker-no-id',
        'worker',
        w.id,
        `${w.name || 'Trabalhador'} · identificação em falta`,
        'Sem CC nem Passaporte registado.',
        { workerId: w.id },
      );
  }
  for (const d of docs.filter((x) => !x.archived)) {
    if (!d.workerId || !wm.has(String(d.workerId)))
      issue(
        issues,
        'critical',
        'document-no-worker',
        'document',
        d.id,
        `${d.type || 'Documento'} · trabalhador inválido`,
        'O documento está desligado de um trabalhador válido.',
        { workerId: d.workerId || '' },
      );
    if (!s(d.type))
      issue(
        issues,
        'high',
        'document-no-type',
        'document',
        d.id,
        'Documento sem tipo',
        'Classifica o documento para permitir regras e pesquisa.',
        { workerId: d.workerId || '' },
      );
    const type = norm(d.type);
    if (!d.expiry && /(passaporte|cartao|carta|seguro|certificado|visto|autorizacao)/.test(type))
      issue(
        issues,
        'medium',
        'document-no-expiry',
        'document',
        d.id,
        `${d.type || 'Documento'} · validade em falta`,
        'Este tipo de documento costuma exigir controlo de validade.',
        { workerId: d.workerId || '' },
      );
  }
}

export function checkTeam(c, issues) {
  const { team, fm, wm } = c;
  for (const a of team.filter((x) => !x.archived)) {
    if (!a.fairId || !fm.has(String(a.fairId)))
      issue(
        issues,
        'critical',
        'team-no-fair',
        'fair_team',
        a.id,
        'Atribuição de equipa sem Feira válida',
        'Relação quebrada.',
        { fairId: a.fairId || '', workerId: a.workerId || '' },
      );
    if (!a.workerId || !wm.has(String(a.workerId)))
      issue(
        issues,
        'critical',
        'team-no-worker',
        'fair_team',
        a.id,
        'Atribuição de equipa sem trabalhador válido',
        'Relação quebrada.',
        { fairId: a.fairId || '', workerId: a.workerId || '' },
      );
  }
}
