// Nomes das entradas do ZIP da Mala da Feira (auditoria F2.4): a pasta inclui a entidade dona do ficheiro
// (stand, hotel, camião…) e nomes repetidos levam " (2)", " (3)"… — nunca há duas entradas iguais.
const str = (v) => String(v ?? '').trim();

// Nome legível de um registo, por tipo. Sem nome conhecido, usa o id.
export function entityLabel(type, record, id = '') {
  const r = record || {};
  const byType = {
    project: () =>
      [r.standNumber || r.stand, r.projectName || r.clientName || r.name].map(str).filter(Boolean).join(' '),
    accommodation: () => str(r.hotel || r.name),
    travel: () => [r.origin, r.destination].map(str).filter(Boolean).join('-') || str(r.company),
    truck: () => str(r.company || r.plate),
    worker: () => str(r.name || r.displayName),
    fair: () => str(r.name),
    invoice: () => str(r.number),
  };
  return str(byType[type]?.() || r.name || r.title || r.description || id);
}

function splitExt(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? [name.slice(0, i), name.slice(i)] : [name, ''];
}

/** Devolve um nome único (sem distinguir maiúsculas) e regista-o em `used`. */
export function uniqueEntryName(name, used) {
  let candidate = name;
  const [stem, ext] = splitExt(name);
  for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${stem} (${n})${ext}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

/**
 * @param {Array<{category?:string, entity_type?:string, entity_id?:string, file_name:string}>} rows
 * @param {(type:string, id:string) => object|null} lookup registo dono do anexo
 * @param {(s:string) => string} safeName
 */
export function bundleEntryNames(rows, lookup, safeName, used = new Set()) {
  return rows.map((a) => {
    const type = str(a.entity_type) || 'entity';
    const owner = entityLabel(type, lookup(type, str(a.entity_id)), str(a.entity_id));
    const folder = [
      safeName(a.category || type || 'Outros'),
      safeName(owner ? `${type}-${owner}` : type),
    ].join('/');
    return uniqueEntryName(`${folder}/${safeName(a.file_name)}`, used);
  });
}
