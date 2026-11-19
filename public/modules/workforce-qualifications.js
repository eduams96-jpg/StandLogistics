const safe = (s) =>
  String(s ?? '').replace(
    /[&<>'"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c],
  );
const day = (v) => {
  if (!v) return null;
  const d = v instanceof Date ? new Date(v) : new Date(String(v).slice(0, 10) + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : d;
};
const key = (v) =>
  String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const uniqueText = (values) => {
  const seen = new Set(),
    out = [];
  for (const raw of values || []) {
    const value = String(raw || '').trim(),
      k = key(value);
    if (!value || !k || seen.has(k)) continue;
    seen.add(k);
    out.push(value);
  }
  return out;
};

export function normalizeSkills(value) {
  if (Array.isArray(value))
    return uniqueText(value.flatMap((v) => (typeof v === 'string' ? v : [v?.name || v?.skill || ''])));
  if (typeof value === 'string') return uniqueText(value.split(/[\n,;]+/));
  return [];
}
export function normalizeCertifications(value) {
  const rows = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[\n,;]+/).map((name) => ({ name }))
      : [];
  const out = [],
    seen = new Set();
  for (const raw of rows) {
    const src = typeof raw === 'string' ? { name: raw } : raw || {},
      name = String(src.name || src.certification || src.type || '').trim(),
      k = key(name);
    if (!name || !k) continue;
    const row = {
      name,
      issuer: String(src.issuer || '').trim(),
      number: String(src.number || src.ref || '').trim(),
      expiry: String(src.expiry || src.validUntil || '').slice(0, 10),
      notes: String(src.notes || '').trim(),
    };
    const signature = [k, key(row.issuer), key(row.number), row.expiry].join('|');
    if (seen.has(signature)) continue;
    seen.add(signature);
    out.push(row);
  }
  return out;
}
export function normalizeRequirements(value) {
  const src = value && typeof value === 'object' ? value : {};
  return {
    skills: normalizeSkills(src.skills || src.competencies),
    certifications: uniqueText(
      Array.isArray(src.certifications)
        ? src.certifications.map((x) => (typeof x === 'string' ? x : x?.name || ''))
        : String(src.certifications || '').split(/[\n,;]+/),
    ),
  };
}
export function certificationValidThrough(cert, throughDate = '') {
  const c = typeof cert === 'string' ? { name: cert } : cert || {};
  if (!String(c.name || '').trim()) return false;
  if (!c.expiry) return true;
  const exp = day(c.expiry),
    through = day(throughDate) || day(new Date());
  return !!(exp && through && exp >= through);
}
export function certificationState(cert, { referenceDate = new Date(), soonDays = 30 } = {}) {
  const c = typeof cert === 'string' ? { name: cert } : cert || {};
  if (!c.expiry) return { key: 'permanent', label: 'Sem validade' };
  const exp = day(c.expiry),
    ref = day(referenceDate);
  if (!exp || !ref) return { key: 'unknown', label: 'Sem validade definida' };
  const days = Math.floor((exp - ref) / 86400000);
  if (days < 0) return { key: 'expired', label: 'Caducada' };
  if (days <= soonDays) return { key: 'soon', label: `Caduca em ${days}d` };
  return { key: 'ok', label: 'Válida' };
}
export function workerMeetsRequirements(worker = {}, requirements = {}, throughDate = '') {
  const req = normalizeRequirements(requirements),
    skills = normalizeSkills(worker.skills || worker.competencies),
    skillKeys = new Set(skills.map(key)),
    certs = normalizeCertifications(worker.certifications),
    missingSkills = req.skills.filter((x) => !skillKeys.has(key(x))),
    missingCertifications = [],
    expiredCertifications = [];
  for (const need of req.certifications) {
    const matches = certs.filter((c) => key(c.name) === key(need));
    if (!matches.length) {
      missingCertifications.push(need);
      continue;
    }
    if (!matches.some((c) => certificationValidThrough(c, throughDate))) expiredCertifications.push(need);
  }
  return {
    ok: !missingSkills.length && !missingCertifications.length && !expiredCertifications.length,
    requirements: req,
    missingSkills,
    missingCertifications,
    expiredCertifications,
    skills,
    certifications: certs,
  };
}
export function qualificationSummary(worker = {}, referenceDate = new Date()) {
  const skills = normalizeSkills(worker.skills || worker.competencies),
    certifications = normalizeCertifications(worker.certifications),
    states = certifications.map((c) => certificationState(c, { referenceDate })),
    expired = states.filter((x) => x.key === 'expired').length,
    soon = states.filter((x) => x.key === 'soon').length,
    valid = states.filter((x) => x.key === 'ok' || x.key === 'permanent').length;
  return {
    skills,
    certifications,
    expired,
    soon,
    valid,
    state: expired ? 'expired' : soon ? 'soon' : certifications.length ? 'ok' : 'empty',
  };
}
export function qualificationIssueLabel(result = {}) {
  const parts = [];
  if (result.missingSkills?.length) parts.push(`competências: ${result.missingSkills.join(', ')}`);
  if (result.missingCertifications?.length)
    parts.push(`certificações: ${result.missingCertifications.join(', ')}`);
  if (result.expiredCertifications?.length)
    parts.push(`certificações sem validade suficiente: ${result.expiredCertifications.join(', ')}`);
  return parts.join(' · ');
}

function certRowHtml(row = {}, { esc = safe } = {}) {
  return `<div class="qualification-cert-row"><input data-cert-name placeholder="Certificação"
    value="${esc(row.name || '')}"><input data-cert-issuer placeholder="Entidade emissora"
    value="${esc(row.issuer || '')}"><input data-cert-number placeholder="N.º / referência"
    value="${esc(row.number || '')}"><input data-cert-expiry type="date"
    value="${esc(row.expiry || '')}"><button type="button" class="icon-btn danger" data-cert-remove
    title="Remover">×</button></div>`;
}
export function workerQualificationsEditorHtml(worker = {}, { esc = safe } = {}) {
  const skills = normalizeSkills(worker.skills || worker.competencies),
    certs = normalizeCertifications(worker.certifications);
  return (
    `<fieldset class="qualification-editor full" data-qualification-editor>
    <legend>Competências & certificações</legend><label class="full">Competências técnicas<textarea
    data-worker-skills rows="2"
    placeholder="Ex.: Montagem, Soldadura TIG, Plataforma elevatória">${esc(skills.join(', '))}</textarea><small>Separa por ` +
    `vírgulas. Usa nomes consistentes para o planeamento automático.</small></label>
    <div class="qualification-cert-head">
    <span>Certificação</span><span>Entidade</span><span>N.º / referência</span><span>Validade</span><span></span>
    </div><div
    data-cert-rows>${(certs.length ? certs : [{}]).map((r) => certRowHtml(r, { esc })).join('')}</div><button
    type="button" class="btn" data-cert-add>+ Certificação</button><small
    class="qualification-help">Uma certificação sem data de validade é tratada como permanente. Para uma Feira, a certificação tem de permanecer válida até ao último dia operacional.</small>
    </fieldset>`
  );
}
export function bindWorkerQualificationsEditor(root) {
  const host = root?.matches?.('[data-qualification-editor]')
    ? root
    : root?.querySelector?.('[data-qualification-editor]');
  if (!host) return;
  const rows = host.querySelector('[data-cert-rows]');
  host.querySelector('[data-cert-add]')?.addEventListener('click', () => {
    rows.insertAdjacentHTML('beforeend', certRowHtml({}));
    bindRemove();
  });
  function bindRemove() {
    host.querySelectorAll('[data-cert-remove]').forEach(
      (b) =>
        (b.onclick = () => {
          const all = host.querySelectorAll('.qualification-cert-row');
          if (all.length === 1) {
            const r = b.closest('.qualification-cert-row');
            r.querySelectorAll('input').forEach((x) => (x.value = ''));
            return;
          }
          b.closest('.qualification-cert-row')?.remove();
        }),
    );
  }
  bindRemove();
}
export function readWorkerQualifications(root) {
  const host = root?.matches?.('[data-qualification-editor]')
    ? root
    : root?.querySelector?.('[data-qualification-editor]');
  if (!host) return { skills: [], certifications: [] };
  const skills = normalizeSkills(host.querySelector('[data-worker-skills]')?.value || ''),
    certifications = normalizeCertifications(
      [...host.querySelectorAll('.qualification-cert-row')].map((r) => ({
        name: r.querySelector('[data-cert-name]')?.value || '',
        issuer: r.querySelector('[data-cert-issuer]')?.value || '',
        number: r.querySelector('[data-cert-number]')?.value || '',
        expiry: r.querySelector('[data-cert-expiry]')?.value || '',
      })),
    );
  return { skills, certifications };
}
export function qualificationsProfileHtml(worker = {}, { esc = safe, fmtDate = (x) => x } = {}) {
  const q = qualificationSummary(worker),
    skillHtml = q.skills.length
      ? `<div class="qualification-chips">${q.skills.map((x) => `<span>${esc(x)}</span>`).join('')}</div>`
      : '<div class="empty">Sem competências registadas.</div>',
    certHtml = q.certifications.length
      ? q.certifications
          .map((c) => {
            const st = certificationState(c);
            return (
              `<div class="qualification-profile-cert ${st.key}">
              <span><b>${esc(c.name)}</b>` +
              `<small>${[c.issuer, c.number].filter(Boolean).map(esc).join(' · ') || 'Sem referência'}</small></span>` +
              `<em>${c.expiry ? `${st.label} · ${fmtDate(c.expiry)}` : st.label}</em>
              </div>`
            );
          })
          .join('')
      : '<div class="empty">Sem certificações registadas.</div>';
  return `<div class="qualification-profile"><div><h5>Competências</h5>${skillHtml}</div><div><h5>Certificações</h5>${certHtml}</div></div>`;
}
