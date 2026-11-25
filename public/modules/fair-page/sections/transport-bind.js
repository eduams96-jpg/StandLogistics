// Ficha da Feira: ligações da secção Transportes (painel "Transporte", passos por perna, "+ camião",
// ações de frete/frotas/danos). O HTML vem de transport.js; aqui só se liga o comportamento.
// ctx: o da página da ficha, com fairData; reopen(fid) redesenha a ficha (vai para o painel e o formulário).
export function bindTransportSection(fid, ctx = {}, d = {}, reopen = () => {}) {
  const sec = document.getElementById('fairSecTransport');
  if (!sec) return;
  const { fairData } = ctx;
  const full = { ...ctx, openFairDetail: reopen };
  const panel = async (opts) =>
    (await import('../../transport/panel.js')).openTransportPanel(fid, full, opts);
  const on = (id, fn) => {
    const b = document.getElementById(id);
    if (b) b.onclick = () => fn(b);
  };

  // O "→" de O que falta passa o passo em data-passo durante o clique (jumpClick).
  on('fairTransportPanelBtn', (b) => panel({ passo: b.dataset.passo || 'cotacoes' }));
  on('fairFreightQuotesBtn', () => panel({ passo: 'cotacoes' }));
  on('fairSecAdjudicationBtn', () => panel({ passo: 'adjudicacao' }));
  on('fairCargoPlannerBtn', async () =>
    (await import('../../fair-cargo-planner.js')).openCargoPlannerModal(fid, '', fairData, ctx),
  );
  on('fairCargoClaimsBtn', async () =>
    (await import('../../cargo-damage-claims.js')).openCargoDamageClaimsModal(fid, '', fairData, ctx),
  );
  on('fairFleetTimelineBtn', async () =>
    (await import('../../fleet-timeline-ui.js')).openFleetTimelineModal(fid, ctx),
  );

  sec.addEventListener('click', async (e) => {
    const t = e.target.closest?.('[data-transport-step],[data-transport-add-truck],[data-transport-claims]');
    if (!t || !sec.contains(t)) return;
    const ds = t.dataset;
    if (ds.transportStep) return panel({ passo: ds.transportStep });
    if (ds.transportAddTruck) {
      const m = await import('../../transport/truck-form.js');
      return m.openTruckForm(fid, full, { leg: ds.transportAddTruck });
    }
    document.getElementById('fairCargoClaimsBtn')?.click();
  });
}
