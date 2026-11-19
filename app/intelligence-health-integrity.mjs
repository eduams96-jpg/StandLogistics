import { norm } from './record-helpers.mjs';
import { issue, dupGroups } from './intelligence-helpers.mjs';

export function checkIntegrity(c, issues) {
  const { workers, suppliers, system } = c;
  for (const x of system.issues || [])
    issue(
      issues,
      'critical',
      `system-${x.kind || 'integrity'}`,
      'system',
      'system',
      x.message || 'Problema de integridade',
      x.message || '',
    );
  for (const x of system.warnings || [])
    issue(
      issues,
      'low',
      `system-warning-${x.kind || 'warning'}`,
      'system',
      'system',
      x.message || 'Aviso do sistema',
      x.message || '',
    );

  for (const [key, rows] of dupGroups(
    workers.filter((x) => !x.archived),
    (x) => norm(x.name),
  ))
    issue(
      issues,
      'medium',
      'duplicate-worker-name',
      'worker',
      rows[0].id,
      `Possível trabalhador duplicado · ${rows[0].name}`,
      `${rows.length} registos com o mesmo nome normalizado.`,
      { relatedIds: rows.map((x) => x.id) },
    );
  for (const [key, rows] of dupGroups(
    workers.filter((x) => x.email),
    (x) => norm(x.email),
  ))
    issue(
      issues,
      'high',
      'duplicate-worker-email',
      'worker',
      rows[0].id,
      `Email repetido · ${rows[0].email}`,
      `${rows.length} trabalhadores usam o mesmo email.`,
      { relatedIds: rows.map((x) => x.id) },
    );
  for (const [key, rows] of dupGroups(
    suppliers.filter((x) => !x.archived),
    (x) => norm(x.name),
  ))
    issue(
      issues,
      'medium',
      'duplicate-supplier-name',
      'supplier',
      rows[0].id,
      `Possível fornecedor duplicado · ${rows[0].name}`,
      `${rows.length} registos com o mesmo nome normalizado.`,
      { relatedIds: rows.map((x) => x.id) },
    );
  for (const [key, rows] of dupGroups(
    suppliers.filter((x) => x.vat),
    (x) => norm(x.vat),
  ))
    issue(
      issues,
      'high',
      'duplicate-supplier-vat',
      'supplier',
      rows[0].id,
      `NIF repetido · ${rows[0].vat}`,
      `${rows.length} fornecedores usam o mesmo NIF.`,
      { relatedIds: rows.map((x) => x.id) },
    );
}
