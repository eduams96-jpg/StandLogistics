import { __pl } from './fair-page/pl.js';
// Stand Logistics — Cubagem, Metros de Chão (LDM) & Plano de Carregamento 2D de Camiões

export const VEHICLE_PRESETS = [
  {
    id: 'tir_standard',
    label: 'Semi-Reboque TIR Standard (13.60m)',
    length: 13.6,
    width: 2.45,
    height: 2.65,
    volumeM3: 88.3,
    maxPayloadKg: 24000,
    maxLdm: 13.6,
    euroPalletCap: 33,
  },
  {
    id: 'tir_mega',
    label: 'Semi-Reboque TIR Mega (13.60m / 3.00m Altura)',
    length: 13.6,
    width: 2.48,
    height: 3.0,
    volumeM3: 101.2,
    maxPayloadKg: 24000,
    maxLdm: 13.6,
    euroPalletCap: 33,
  },
  {
    id: 'van_35t',
    label: 'Carrinha 3.5t / Box Longa (4.20m)',
    length: 4.2,
    width: 2.1,
    height: 2.2,
    volumeM3: 19.4,
    maxPayloadKg: 1200,
    maxLdm: 4.2,
    euroPalletCap: 5,
  },
];

export const CARGO_VOLUME_PRESETS = [
  { id: 'europallet', label: 'Europalete (1.20 x 0.80 m)', length: 1.2, width: 0.8, height: 1.4, ldm: 0.4 },
  {
    id: 'ind_pallet',
    label: 'Palete Industrial (1.20 x 1.00 m)',
    length: 1.2,
    width: 1.0,
    height: 1.5,
    ldm: 0.5,
  },
  {
    id: 'crate_long',
    label: 'Caixa Longa de Perfis (3.00 x 0.80 m)',
    length: 3.0,
    width: 0.8,
    height: 1.2,
    ldm: 1.0,
  },
  {
    id: 'flightcase_std',
    label: 'Flightcase / Baú (1.20 x 0.60 m)',
    length: 1.2,
    width: 0.6,
    height: 1.1,
    ldm: 0.3,
  },
  { id: 'custom', label: 'Medida Personalizada (C x L x A)', length: 0, width: 0, height: 0, ldm: 0 },
];

export function calculateItemLdm(
  lengthM,
  widthM,
  qty = 1,
  isStackable = false,
  stackLayers = 1,
  truckWidthM = 2.4,
) {
  const l = Number(lengthM) || 0;
  const w = Number(widthM) || 0;
  const q = Number(qty) || 1;
  const refWidth = Number(truckWidthM) > 0 ? Number(truckWidthM) : 2.4;
  if (l <= 0 || w <= 0) return 0;
  const rawLdm = (l * w) / refWidth;
  const divisor = isStackable && stackLayers > 1 ? stackLayers : 1;
  const itemLdm = (rawLdm * q) / divisor;
  return Math.round(itemLdm * 100) / 100;
}

export function buildTruckCargoPlanModel({ truck = {}, cargoItems = [], projects = [] } = {}) {
  const pMap = new Map((projects || []).map((p) => [String(p.id), p]));
  const preset = VEHICLE_PRESETS.find((p) => p.id === truck.vehicleType) || VEHICLE_PRESETS[0];

  const vehicleLength = Number(truck.customLength || preset.length || 13.6);
  const vehicleWidth = Number(truck.customWidth || preset.width || 2.45);
  const vehicleHeight = Number(truck.customHeight || preset.height || 2.65);
  const vehicleMaxPayload = Number(truck.customMaxPayload || preset.maxPayloadKg || 24000);
  const computedVol = Math.round(vehicleLength * vehicleWidth * vehicleHeight * 10) / 10;
  const vehicleVolume = Number(truck.customVolume || computedVol || preset.volumeM3 || 88);

  const tid = String(truck.id || '');
  const items = (cargoItems || [])
    .filter(
      (c) =>
        !c.archived &&
        (c.lengthM || c.widthM || c.ldm || c.truckId) &&
        (!tid || tid === 'sim_truck' || !c.truckId || String(c.truckId) === tid),
    )
    .map((c, idx) => {
      const len = Number(c.lengthM || c.length || 1.2);
      const wid = Number(c.widthM || c.width || 0.8);
      const hei = Number(c.heightM || c.height || 1.4);
      const qtyRaw = String(c.quantity ?? c.qty ?? '1').replace(/[^\d.]/g, '');
      const qty = Math.max(1, Number(qtyRaw) || 1);
      const weightUnitKg = Number(c.weightKg || c.weight || 0);
      const isStack = !!c.isStackable;
      const stackLayers = isStack ? Math.max(2, Number(c.stackLayers || 2)) : 1;

      const ldm = Number(c.ldm) || calculateItemLdm(len, wid, qty, isStack, stackLayers, 2.4);
      const totalWeightKg = weightUnitKg * qty;
      const volumeM3 = Math.round(len * wid * hei * qty * 100) / 100;
      const proj = pMap.get(String(c.projectId)) || {};
      const stackedHeightM =
        isStack && qty > 1 ? Math.round(hei * Math.min(qty, stackLayers) * 100) / 100 : hei;
      const isItemOverHeight = stackedHeightM > vehicleHeight;
      const isItemOverWidth = wid > vehicleWidth;

      return {
        id: c.id || `item_${idx + 1}`,
        title: c.title || c.description || `Volume ${idx + 1}`,
        category: c.category || 'Geral',
        projectId: c.projectId || '',
        projectName: proj.projectName || proj.name || 'Geral',
        stand: proj.stand || '',
        hall: proj.hall || '',
        lengthM: len,
        widthM: wid,
        heightM: hei,
        stackedHeightM,
        isItemOverHeight,
        isItemOverWidth,
        quantity: qty,
        isStackable: isStack,
        stackLayers,
        ldm,
        weightUnitKg,
        totalWeightKg,
        volumeM3,
        stowageOrder: Number(c.stowageOrder || idx + 1), // 1 = fundo do camião, N = porta
        notes: c.notes || '',
      };
    });

  // Ordenação LIFO: Para carregar (1..N fundo -> porta). Para descarregar na feira (N..1 porta -> fundo)
  items.sort((a, b) => a.stowageOrder - b.stowageOrder);

  // Construção da Planta 2D de Chão (Shelf Packing 2D ao longo do Comprimento x Largura)
  const floorBlocks = [];
  let xCursor = 0;
  let yCursor = 0;
  let rowMaxLen = 0;
  const palette = ['#2563eb', '#0284c7', '#0d9488', '#4f46e5', '#7c3aed', '#059669', '#d97706'];

  items.forEach((it, itemIdx) => {
    const footprintsCount =
      it.isStackable && it.stackLayers > 1 ? Math.ceil(it.quantity / it.stackLayers) : it.quantity;
    const color = palette[itemIdx % palette.length];

    for (let u = 0; u < footprintsCount; u++) {
      const bLen = it.lengthM;
      const bWid = Math.min(it.widthM, vehicleWidth);
      if (yCursor > 0 && yCursor + it.widthM > vehicleWidth + 0.03) {
        xCursor = Math.round((xCursor + rowMaxLen) * 100) / 100;
        yCursor = 0;
        rowMaxLen = 0;
      }
      const xPos = xCursor;
      const yPos = yCursor;
      yCursor = Math.round((yCursor + it.widthM) * 100) / 100;
      if (bLen > rowMaxLen) rowMaxLen = bLen;

      floorBlocks.push({
        id: `${it.id}_${u}`,
        itemId: it.id,
        order: it.stowageOrder,
        title: it.title,
        x: xPos,
        y: yPos,
        lengthM: bLen,
        widthM: bWid,
        rawWidthM: it.widthM,
        heightM: it.stackedHeightM,
        isStackable: it.isStackable,
        isOverHeight: it.isItemOverHeight,
        isOverLength: xPos + bLen > vehicleLength,
        color,
      });
    }
  });

  const usedFloorLengthM = Math.round((xCursor + rowMaxLen) * 100) / 100;
  const maxItemHeightM = items.reduce((m, it) => Math.max(m, it.stackedHeightM || 0), 0);
  const isOverHeight = items.some((it) => it.isItemOverHeight);

  const totalLdm = Math.round(items.reduce((s, it) => s + (Number(it.ldm) || 0), 0) * 100) / 100;
  const totalWeightKg = items.reduce((s, it) => s + (Number(it.totalWeightKg) || 0), 0);
  const totalVolumeM3 = Math.round(items.reduce((s, it) => s + (Number(it.volumeM3) || 0), 0) * 100) / 100;
  const totalVolumesCount = items.reduce((s, it) => s + (Number(it.quantity) || 1), 0);

  const ldmOccupancyPct = Math.min(100, Math.round((totalLdm / (vehicleLength || 13.6)) * 100));
  const weightOccupancyPct = Math.min(100, Math.round((totalWeightKg / (vehicleMaxPayload || 24000)) * 100));
  const volumeOccupancyPct = Math.min(100, Math.round((totalVolumeM3 / (vehicleVolume || 88)) * 100));

  const isOverLdm = totalLdm > vehicleLength || usedFloorLengthM > vehicleLength;
  const isOverWeight = totalWeightKg > vehicleMaxPayload;

  return {
    truckId: tid,
    truckName: truck.company || truck.name || 'Camião',
    plate: truck.plate || 'Sem matrícula',
    driver: truck.driver || 'Sem motorista',
    preset,
    vehicleLength,
    vehicleWidth,
    vehicleHeight,
    vehicleMaxPayload,
    vehicleVolume,
    items,
    floorBlocks,
    usedFloorLengthM,
    maxItemHeightM,
    isOverHeight,
    totalLdm,
    totalWeightKg,
    totalVolumeM3,
    totalVolumesCount,
    ldmOccupancyPct,
    weightOccupancyPct,
    volumeOccupancyPct,
    isOverLdm,
    isOverWeight,
  };
}

export function formatCargoPlanSummaryText(plan, fairName = 'Feira') {
  const lines = [];
  lines.push(`🚛 PLANO DE CARGA & LDM — ${fairName}`);
  lines.push(
    `Viatura: ${plan.truckName} (${plan.plate}) | Dimensões: ${plan.vehicleLength}m × ${plan.vehicleWidth}m × ${plan.vehicleHeight}m`,
  );
  lines.push(
    `• Ocupação LDM: ${plan.totalLdm} / ${plan.vehicleLength} m LDM (${plan.ldmOccupancyPct}%) | Comprimento 2D ocupado: ${plan.usedFloorLengthM} m`,
  );
  lines.push(
    `• Peso Estimado: ${plan.totalWeightKg} / ${plan.vehicleMaxPayload} kg (${plan.weightOccupancyPct}%)`,
  );
  lines.push(
    `• Volume Total: ${plan.totalVolumeM3} / ${plan.vehicleVolume} m³ (${plan.volumeOccupancyPct}%)`,
  );
  lines.push(`• Quantidade de Volumes: ${__pl(plan.totalVolumesCount, 'unidade', 'unidades')}`);
  if (plan.isOverLdm) lines.push(`⚠️ ATENÇÃO: Limite de comprimento/LDM excedido!`);
  if (plan.isOverHeight)
    lines.push(
      `⚠️ ATENÇÃO: Altura máxima do camião (${plan.vehicleHeight}m) excedida (${plan.maxItemHeightM}m)!`,
    );
  if (plan.isOverWeight)
    lines.push(`⚠️ ATENÇÃO: Carga com excesso de peso em ${plan.totalWeightKg - plan.vehicleMaxPayload} kg!`);
  lines.push('\nORDEM DE CARGA / ESTIVA (FUNDO → PORTA / LIFO):');
  plan.items.forEach((it, i) => {
    lines.push(
      `  ${i + 1}. [${it.stowageOrder}] ${it.title} (${it.quantity}x ${it.lengthM}×${it.widthM}×${it.heightM}m) — ${it.ldm} LDM ` +
        `| ${it.totalWeightKg} kg | Destino: ${it.projectName} ${it.hall ? `(${it.hall}/${it.stand})` : ''}`,
    );
  });
  return lines.join('\n');
}

export async function openCargoPlannerModal(fid, truckId, fairDataFn, ctx) {
  const { $, $$, esc, api, modal, closeModal, toast } = ctx;
  const d =
    fid && fairDataFn
      ? await fairDataFn(fid)
      : { fair: { name: 'Simulador Global' }, truck: [], fair_checklist: [], project: [] };
  let trucks = d.truck || [];
  let isVirtualTruck = false;
  if (!trucks.length) {
    isVirtualTruck = true;
    trucks = [
      {
        id: 'sim_truck',
        company: 'Viatura Padrão / Simulador',
        plate: '13.60m TIR',
        vehicleType: 'tir_standard',
        customLength: 13.6,
        customWidth: 2.45,
        customHeight: 2.65,
      },
    ];
  }
  const curTruckId = truckId || trucks[0].id;
  const currentTruck = trucks.find((t) => String(t.id) === String(curTruckId)) || trucks[0];

  let rawChecklist = d.fair_checklist || [];

  const render2DVisualHtml = (plan) => {
    const maxLen = Math.max(plan.vehicleLength, plan.usedFloorLengthM, 1);
    const truckBoxPct = Math.min(100, (plan.vehicleLength / maxLen) * 100);

    // Blocos na Planta Superior (Comprimento x Largura)
    const topBlocksHtml = plan.floorBlocks
      .map((b) => {
        const leftPct = Math.min(99, (b.x / maxLen) * 100);
        const widthPct = Math.max(1.8, (b.lengthM / maxLen) * 100);
        const topPct = Math.min(95, (b.y / (plan.vehicleWidth || 2.45)) * 100);
        const heightPct = Math.max(
          12,
          Math.min(100 - topPct, (b.widthM / (plan.vehicleWidth || 2.45)) * 100),
        );
        const bg = b.isOverLength || b.isOverHeight ? '#dc2626' : b.color;
        return (
          `<div
          title="Ordem ${b.order}: ${esc(b.title)} (${b.lengthM}m × ${b.rawWidthM}m × ${b.heightM}m alt.)"
          style="position:absolute;left:${leftPct}%;top:${topPct}%;width:${widthPct}%;height:${heightPct}%;background:${bg};border:1px ` +
          `solid ` +
          `rgba(255,255,255,0.85);border-radius:3px;color:#fff;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;overflow:hidden;white-space:nowrap;padding:0 ` +
          `2px;box-sizing:border-box;box-shadow:0 1px 2px rgba(0,0,0,0.2)">
        <span>${b.order}. ${esc(b.title.slice(0, 10))}</span>
      </div>`
        );
      })
      .join('');

    // Perfil Lateral de Altura (Comprimento x Altura)
    const maxHei = Math.max(plan.vehicleHeight, plan.maxItemHeightM, 1);
    const sideBlocksHtml = plan.floorBlocks
      .map((b) => {
        const leftPct = Math.min(99, (b.x / maxLen) * 100);
        const widthPct = Math.max(1.8, (b.lengthM / maxLen) * 100);
        const hPct = Math.min(100, Math.max(10, (b.heightM / maxHei) * 100));
        const bg = b.isOverHeight ? '#dc2626' : b.color;
        return (
          `<div title="${esc(b.title)} — Altura: ${b.heightM}m / ${plan.vehicleHeight}m"
          style="position:absolute;left:${leftPct}%;bottom:0;width:${widthPct}%;height:${hPct}%;background:${bg};opacity:0.88;border:1px ` +
          `solid rgba(255,255,255,0.85);border-radius:3px 3px 0 ` +
          `0;color:#fff;font-size:9px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;padding-bottom:2px;box-sizing:border-box">
        <span>${b.heightM}m</span>
      </div>`
        );
      })
      .join('');

    const heightLimitBottomPct = Math.min(100, (plan.vehicleHeight / maxHei) * 100);

    const rulerTicks = [0, 0.25, 0.5, 0.75, 1]
      .map((f) => Math.round(plan.vehicleLength * f * 10) / 10)
      .map((m) => `<span>${m}m</span>`)
      .join('');

    return `
      <div class="cgp-plan">
        <div class="cgp-plan-head">
          <div>
            <b class="cgp-plan-title">🚛 Disposição Superior na Galera (${plan.vehicleLength}m × ${plan.vehicleWidth}m)</b>
            <small class="cgp-plan-sub">1 = Fundo junto à cabine · Último = Portas traseiras (primeiro a descarregar no pavilhão)</small>
          </div>
          <span class="cgp-occ-badge ${plan.usedFloorLengthM > plan.vehicleLength ? 'over' : ''}">
            Ocupado: <b>${plan.usedFloorLengthM}m</b> / ${plan.vehicleLength}m
            ${plan.isOverHeight ? ` · <span class="cgp-warn">⚠️ Altura ${plan.maxItemHeightM}m > ${plan.vehicleHeight}m</span>` : ''}
          </span>
        </div>
        <div class="cgp-trailer-wrap">
          <div class="cgp-cab"><span>🚛</span><small>CABINE</small></div>
          <div class="cgp-top">
            <div class="cgp-bed" style="width:${truckBoxPct}%"></div>
            <div class="cgp-label-left">FUNDO (0m)</div>
            <div class="cgp-label-right">PORTAS (${plan.vehicleLength}m)</div>
            ${
              topBlocksHtml ||
              '<div class="cgp-nodata">Adiciona paletes, caixas ou flightcases abaixo para desenhar o plano de carga do camião</div>'
            }
          </div>
        </div>
        <div class="cgp-ruler">${rulerTicks}</div>

        <div class="cgp-side-head">
          <b class="cgp-side-title">↕️ Perfil Lateral de Altura (Teto útil: ${plan.vehicleHeight}m)</b>
          <small class="cgp-side-max">Ponto mais alto da carga: <b>${plan.maxItemHeightM || 0}m</b></small>
        </div>
        <div class="cgp-side">
          <div class="cgp-roof-line" style="bottom:${heightLimitBottomPct}%"></div>
          ${sideBlocksHtml}
        </div>
      </div>
    `;
  };

  const renderModal = () => {
    const plan = buildTruckCargoPlanModel({
      truck: currentTruck,
      cargoItems: rawChecklist,
      projects: d.project || [],
    });

    const ldmColor = plan.isOverLdm ? '#dc2626' : plan.ldmOccupancyPct > 85 ? '#d97706' : '#16a34a';
    const weightColor = plan.isOverWeight ? '#dc2626' : '#2563eb';
    const fairLabel = d.fair?.name ? ` · ${esc(d.fair.name)}` : '';

    return `
      <div class="modal-head cgp-modal-head">
        <div>
          <h3>📐 Plano de Carga${fairLabel}</h3>
          <small>Planeamento visual 2D de estiva, ocupação da galera, peso e sequência de carga do camião.</small>
        </div>
        <div class="cgp-head-actions">
          <button type="button" class="btn" id="cpCopySummaryBtn">📋 Copiar resumo</button>
          <button class="btn" data-close>Fechar</button>
        </div>
      </div>

      <div class="cp-toolbar cgp-config-bar">
        <label class="cp-f cp-wide"><span>🚛 Camião / Viatura</span>
          <select id="cpTruckSelect">
            ${trucks
              .map(
                (t) => `<option value="${esc(t.id)}"
              ${String(t.id) === String(currentTruck.id) ? 'selected' : ''}>${esc(t.company || 'Camião')} (${esc(t.plate || 'Sem matrícula')})</option>`,
              )
              .join('')}
          </select>
        </label>
        <label class="cp-f cp-wide"><span>Tipologia de galera</span>
          <select id="cpPresetSelect">
            ${VEHICLE_PRESETS.map((vp) => `<option value="${vp.id}" ${vp.id === currentTruck.vehicleType ? 'selected' : ''}>${esc(vp.label)}</option>`).join('')}
          </select>
        </label>
        <div class="cp-dims" title="As medidas gravam automaticamente ao alterar">
          <label class="cp-f"><span>Comp. (m)</span><input type="number" step="0.05" id="cpCustomLength" value="${plan.vehicleLength}"></label>
          <i>×</i>
          <label class="cp-f"><span>Larg. (m)</span><input type="number" step="0.05" id="cpCustomWidth" value="${plan.vehicleWidth}"></label>
          <i>×</i>
          <label class="cp-f"><span>Alt. (m)</span><input type="number" step="0.05" id="cpCustomHeight" value="${plan.vehicleHeight}"></label>
        </div>
      </div>

      <div class="cp-meters cgp-kpi-grid">
        <div class="cp-meter cgp-kpi-floor"><span>Ocupação de chão</span><b
          style="color:${ldmColor}">${plan.totalLdm} <small>/ ${plan.vehicleLength} m</small></b><div
          class="cp-bar"><i style="width:${Math.min(100, plan.ldmOccupancyPct)}%;background:${ldmColor}"></i>
          </div>
          <small>${plan.ldmOccupancyPct}% ocupado · folga ${Math.max(0, Math.round((plan.vehicleLength - plan.totalLdm) * 100) / 100)} m</small>
          </div>
        <div class="cp-meter cgp-kpi-weight"><span>Carga útil / Peso</span><b
          style="color:${weightColor}">${plan.totalWeightKg} <small>/ ${plan.vehicleMaxPayload} kg</small></b>
          <div class="cp-bar"><i
          style="width:${Math.min(100, plan.weightOccupancyPct)}%;background:${weightColor}"></i></div>
          <small>${plan.weightOccupancyPct}% da capacidade máxima</small></div>
        <div class="cp-meter cgp-kpi-vol">
          <span>Volume & Altura</span><b>${plan.totalVolumeM3 ?? 0} <small>/ ${plan.vehicleVolume ?? ''} m³</small></b>
          <div class="cp-bar"><i
          style="width:${Math.min(100, plan.volumeOccupancyPct)}%;background:#0284c7"></i></div>
          <small>${__pl(plan.totalVolumesCount, 'volume', 'volumes')} · altura máx. ${plan.maxItemHeightM || 0} m</small>
          </div>
      </div>

      ${render2DVisualHtml(plan)}

      <div class="cp-list-head cgp-section-head">
        <h4>📦 Lista de Volumes & Ordem de Estiva <small>1 = fundo da galera → último = portas traseiras</small></h4>
      </div>
      <form class="cp-add cgp-add-card" id="cpAddForm" autocomplete="off">
        <div class="cp-presets"><span class="cgp-preset-lbl">Formatos rápidos:</span>${CARGO_VOLUME_PRESETS.filter(
          (p) => p.length > 0,
        )
          .map(
            (p) =>
              `<button type="button" class="cp-chip" data-cp-preset="${p.id}">+ ${esc(p.label.replace(/\s*\(.*\)$/, ''))}</button>`,
          )
          .join('')}</div>
        <div class="cp-add-row">
          <input id="cpNewTitle" placeholder="Descrição do volume (ex.: Palete painéis, Flightcase LED...)" required>
          <select id="cpNewProj"><option value="">Stand / Geral da Feira</option>${(d.project || [])
            .map(
              (p) => `<option
            value="${esc(p.id)}">${esc(p.projectName || p.name || 'Stand')}${p.stand ? ` · ${esc(p.stand)}` : ''}</option>`,
            )
            .join('')}</select>
          <label title="Quantidade"><span>Qtd</span><input type="number" id="cpNewQty" value="1" min="1"></label>
          <label title="Comprimento (m)"><span>C (m)</span><input type="number" step="0.05" id="cpNewLen" value="1.20"></label>
          <label title="Largura (m)"><span>L (m)</span><input type="number" step="0.05" id="cpNewWid" value="0.80"></label>
          <label title="Altura por unidade (m)"><span>A (m)</span><input type="number" step="0.05" id="cpNewHei" value="1.40"></label>
          <label title="Peso por unidade (kg)"><span>Peso (kg)</span><input type="number" step="1" id="cpNewWeight" value="150"></label>
          <label class="cp-stack" title="Empilhável em 2 camadas"><input type="checkbox" id="cpNewStack"> Empilhável</label>
          <button class="btn primary" id="cpAddVolumeBtn">+ Adicionar</button>
        </div>
      </form>

      <div class="cp-table-wrap cgp-table-card">
        <table class="cp-table">
          <thead>
            <tr>
              <th class="cgp-th-order">Estiva</th>
              <th>Volume / Descrição</th>
              <th>Stand / Destino</th>
              <th class="cgp-right">Medidas (C×L×A)</th>
              <th class="cgp-right">Qtd</th>
              <th class="cgp-right">Ocupação</th>
              <th class="cgp-right">Peso Tot.</th>
              <th class="cgp-th-actions"></th>
            </tr>
          </thead>
          <tbody>
            ${
              plan.items.length
                ? plan.items
                    .map(
                      (it) => `
              <tr>
                <td class="cgp-center"><span class="tag cgp-bold">${it.stowageOrder}</span></td>
                <td>
                  <b>${esc(it.title)}</b>
                  ${it.isStackable ? ' <span class="tag ok cgp-tag-small">Empilhável</span>' : ''}
                  ${it.isItemOverHeight ? ` <span class="tag bad cgp-tag-small">Altura ${it.stackedHeightM}m > ${plan.vehicleHeight}m</span>` : ''}
                </td>
                <td>${esc(it.projectName)}${it.hall ? ` <small class="muted">(${esc(it.hall)}/${esc(it.stand)})</small>` : ''}</td>
                <td class="cgp-right">${it.lengthM} × ${it.widthM} × ${it.heightM} m</td>
                <td class="cgp-right"><b>${it.quantity}</b></td>
                <td class="cgp-ldm">${it.ldm} m</td>
                <td class="cgp-right">${it.totalWeightKg ? `${it.totalWeightKg} kg` : '—'}</td>
                <td class="cgp-right-nowrap">
                  <button type="button" class="icon-btn" data-cp-move-up="${esc(it.id)}" title="Mover para o fundo">↑</button>
                  <button type="button" class="icon-btn" data-cp-move-down="${esc(it.id)}" title="Mover para a porta">↓</button>
                  <button type="button" class="icon-btn danger" data-cp-del="${esc(it.id)}" title="Remover volume">×</button>
                </td>
              </tr>
            `,
                    )
                    .join('')
                : '<tr><td colspan="8" class="cgp-empty-row">Sem volumes. Escolhe um tipo acima (ex.: Europalete), indica a quantidade e carrega em Enter.</td></tr>'
            }
          </tbody>
        </table>
      </div>

    `;
  };

  modal(renderModal());

  const persistTruckDims = async (patch) => {
    Object.assign(currentTruck, patch);
    if (!isVirtualTruck && currentTruck.id && currentTruck.id !== 'sim_truck') {
      await api('/records/truck/' + encodeURIComponent(currentTruck.id), {
        method: 'PATCH',
        json: { ...currentTruck, ...patch },
      });
    }
    $('#modalContainer').innerHTML = renderModal();
    attachEvents();
  };

  const attachEvents = () => {
    const truckSel = $('#cpTruckSelect');
    if (truckSel) {
      truckSel.onchange = () => {
        closeModal();
        openCargoPlannerModal(fid, truckSel.value, fairDataFn, ctx);
      };
    }
    const presetSel = $('#cpPresetSelect');
    if (presetSel) {
      presetSel.onchange = async () => {
        const vp = VEHICLE_PRESETS.find((p) => p.id === presetSel.value) || VEHICLE_PRESETS[0];
        await persistTruckDims({
          vehicleType: vp.id,
          customLength: vp.length,
          customWidth: vp.width,
          customHeight: vp.height,
          customVolume: vp.volumeM3,
        });
        toast('Tipo e dimensões da viatura atualizados');
      };
    }
    const saveDims = async () => {
      const customLength = Number($('#cpCustomLength')?.value) || 13.6;
      const customWidth = Number($('#cpCustomWidth')?.value) || 2.45;
      const customHeight = Number($('#cpCustomHeight')?.value) || 2.65;
      if (
        customLength === Number(currentTruck.customLength) &&
        customWidth === Number(currentTruck.customWidth) &&
        customHeight === Number(currentTruck.customHeight)
      )
        return;
      const customVolume = Math.round(customLength * customWidth * customHeight * 10) / 10;
      await persistTruckDims({ customLength, customWidth, customHeight, customVolume });
      toast('Medidas do camião atualizadas');
    };
    ['#cpCustomLength', '#cpCustomWidth', '#cpCustomHeight'].forEach((sel) => {
      const el = $(sel);
      if (el) el.onchange = saveDims;
    });
    $$('[data-cp-preset]').forEach((b) => {
      b.onclick = () => {
        const p = CARGO_VOLUME_PRESETS.find((x) => x.id === b.dataset.cpPreset);
        if (!p) return;
        $('#cpNewLen').value = p.length.toFixed(2);
        $('#cpNewWid').value = p.width.toFixed(2);
        if (p.height > 0) $('#cpNewHei').value = p.height.toFixed(2);
        if (!$('#cpNewTitle').value.trim()) $('#cpNewTitle').value = p.label.replace(/\s*\(.*\)$/, '');
        $$('[data-cp-preset]').forEach((x) => x.classList.toggle('active', x === b));
        $('#cpNewQty').focus();
        $('#cpNewQty').select();
      };
    });
    const addForm = $('#cpAddForm');
    if (addForm) {
      addForm.onsubmit = async (e) => {
        e.preventDefault();
        const len = Number($('#cpNewLen').value) || 1.2;
        const wid = Number($('#cpNewWid').value) || 0.8;
        const hei = Number($('#cpNewHei').value) || 1.4;
        const qty = Number($('#cpNewQty').value) || 1;
        const weight = Number($('#cpNewWeight').value) || 0;
        const stack = $('#cpNewStack').checked;
        const newItem = {
          fairId: fid || '',
          truckId: currentTruck.id === 'sim_truck' ? '' : currentTruck.id,
          projectId: $('#cpNewProj').value,
          title: $('#cpNewTitle').value.trim(),
          category: 'Estrutura / Volumes',
          quantity: `${qty} un`,
          lengthM: len,
          widthM: wid,
          heightM: hei,
          weightKg: weight,
          isStackable: stack,
          stackLayers: stack ? 2 : 1,
          ldm: calculateItemLdm(len, wid, qty, stack, stack ? 2 : 1),
          stowageOrder:
            Math.max(
              0,
              ...buildTruckCargoPlanModel({
                truck: currentTruck,
                cargoItems: rawChecklist,
                projects: [],
              }).items.map((x) => Number(x.stowageOrder) || 0),
            ) + 1,
          checked: false,
        };
        if (fid) {
          const res = await api('/records/fair_checklist', { method: 'POST', json: newItem });
          rawChecklist.push(res?.item || { ...newItem, id: `sim_${Date.now()}` });
        } else {
          rawChecklist.push({ ...newItem, id: `sim_${Date.now()}` });
        }
        $('#modalContainer').innerHTML = renderModal();
        attachEvents();
        $('#cpNewTitle')?.focus();
        toast('Volume adicionado');
      };
    }
    const copyBtn = $('#cpCopySummaryBtn');
    if (copyBtn) {
      copyBtn.onclick = () => {
        const plan = buildTruckCargoPlanModel({
          truck: currentTruck,
          cargoItems: rawChecklist,
          projects: d.project || [],
        });
        const txt = formatCargoPlanSummaryText(plan, d.fair?.name || 'Feira');
        navigator.clipboard?.writeText(txt);
        toast('📋 Resumo LDM copiado para a área de transferência!');
      };
    }
    $$('[data-cp-move-up]').forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.cpMoveUp;
        const item = rawChecklist.find((x) => String(x.id) === String(id));
        if (item) {
          item.stowageOrder = Math.max(1, (Number(item.stowageOrder) || 1) - 1);
          if (fid && !String(id).startsWith('sim_')) {
            await api('/records/fair_checklist/' + encodeURIComponent(id), {
              method: 'PATCH',
              json: { stowageOrder: item.stowageOrder },
            });
          }
          $('#modalContainer').innerHTML = renderModal();
          attachEvents();
        }
      };
    });
    $$('[data-cp-move-down]').forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.cpMoveDown;
        const item = rawChecklist.find((x) => String(x.id) === String(id));
        if (item) {
          item.stowageOrder = (Number(item.stowageOrder) || 1) + 1;
          if (fid && !String(id).startsWith('sim_')) {
            await api('/records/fair_checklist/' + encodeURIComponent(id), {
              method: 'PATCH',
              json: { stowageOrder: item.stowageOrder },
            });
          }
          $('#modalContainer').innerHTML = renderModal();
          attachEvents();
        }
      };
    });
    $$('[data-cp-del]').forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.cpDel;
        if (fid && !String(id).startsWith('sim_')) {
          await api('/records/fair_checklist/' + encodeURIComponent(id), { method: 'DELETE' });
        }
        rawChecklist = rawChecklist.filter((x) => String(x.id) !== String(id));
        $('#modalContainer').innerHTML = renderModal();
        attachEvents();
        toast('Volume removido');
      };
    });
  };

  attachEvents();
}
