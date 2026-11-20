// Ficha da Feira: Contactos. Puro: recebe `v`, devolve HTML.
import { phaseAttr } from '../phases.js';

function contactRow(x, esc) {
  return (
    `<div class="mini-row action-row"><b>${esc(x.name || x.role || 'Contacto')}</b>` +
    `<span>${esc([x.phone, x.email].filter(Boolean).join(' · '))}</span><div class="row-actions">` +
    `<button class="icon-btn" data-fair-contact="${esc(x.id)}">✎</button>` +
    `<button class="icon-btn danger" data-fair-delete="contact|${esc(x.id)}|Contacto">×</button></div></div>`
  );
}

export function contactsSectionHtml({ d, esc, canEdit }) {
  const add = canEdit === false ? '' : '<button class="btn" id="fairAddContact">+ Contacto</button>';
  const rows =
    d.contact.map((x) => contactRow(x, esc)).join('') ||
    '<div class="empty helpful">Sem contactos. Adiciona organização, cliente, recinto ou emergência.</div>';
  return (
    `<section class="card fair-secondary" id="fairSecContacts" ${phaseAttr('fairSecContacts')}>` +
    `<div class="card-head"><h4>Contactos</h4>${add}</div>` +
    `${rows}</section>`
  );
}
