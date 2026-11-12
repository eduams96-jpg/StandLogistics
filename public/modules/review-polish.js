const __pl=(n,s,p)=>`${n} ${Number(n)===1?s:p}`;
const str=v=>String(v??'');
const readinessRank={critical:0,attention:1,ready:2};

export function selectTodayFairCards(fairs=[],limit=6){
  const rows=(fairs||[]).slice().sort((a,b)=>{
    const ra=readinessRank[str(a?.readiness)]??9,rb=readinessRank[str(b?.readiness)]??9;
    if(ra!==rb)return ra-rb;
    const da=a?.days!=null&&Number.isFinite(Number(a.days))?Number(a.days):99999,db=b?.days!=null&&Number.isFinite(Number(b.days))?Number(b.days):99999;
    if(da!==db)return da-db;
    return str(a?.name).localeCompare(str(b?.name),'pt-PT');
  });
  const selected=rows.slice(0,Math.max(1,Number(limit)||6));
  const hidden=rows.slice(selected.length),hiddenReady=hidden.filter(x=>x?.readiness==='ready').length,hiddenAttention=hidden.length-hiddenReady;
  return {selected,hiddenCount:hidden.length,hiddenReady,hiddenAttention,total:rows.length};
}

export function fairSetupMissingModel({projects=0,team=0,points=0,documents=0,stay=0,travel=0}={}){
  const source=[
    ['project','Projetos / Stands',projects,'Criar projeto'],
    ['team','Equipa',team,'Gerir equipa'],
    ['point','Tarefas / requisitos',points,'Criar ponto'],
    ['file','Documentos',documents,'Adicionar ficheiro'],
    ['stay','Alojamento',stay,'Adicionar alojamento'],
    ['travel','Viagens',travel,'Adicionar viagem']
  ];
  return source.filter(([, ,count])=>!Number(count||0)).map(([key,label,,action])=>({key,label,action}));
}

export function fairSetupMissingHtml(items=[],{esc=str,canEdit=true}={}){
  if(!items.length)return '';
  return `<section class="card fair-span2 fair-setup-queue"><div class="card-head"><div><h4>Ainda por configurar</h4><small>${__pl(items.length,'área','áreas')} sem dados. Mantemos os cartões vazios fora da vista operacional para reduzir ruído.</small></div><span class="tag">${items.length}</span></div><div class="fair-setup-grid">${items.map(x=>`<div><span>${esc(x.label)}</span>${canEdit?`<button type="button" class="btn" data-fair-setup-action="${esc(x.key)}">${esc(x.action)}</button>`:'<small>Sem informação</small>'}</div>`).join('')}</div></section>`;
}

const planTypeLabels={fair:'Feira',travel:'Viagem',stay:'Alojamento',truck:'Camião',task:'Tarefa',requirement:'Requisito',document:'Documento',availability:'Indisponibilidade'};
const windowLabels={overdue:'Atrasados',today:'Hoje','7':'Próx. 7 dias','30':'Próx. 30 dias'};
export function planningFilterContext({filters={},visible=0,total=0,fairMap=new Map()}={}){
  const chips=[];
  if(filters.q)chips.push({key:'q',label:`Pesquisa: ${filters.q}`});
  if(filters.fair)chips.push({key:'fair',label:`Feira: ${fairMap.get(str(filters.fair))?.name||filters.fair}`});
  if(filters.type)chips.push({key:'type',label:`Tipo: ${planTypeLabels[filters.type]||filters.type}`});
  if(filters.window)chips.push({key:'window',label:`Data: ${windowLabels[str(filters.window)]||filters.window}`});
  return {chips,visible:Number(visible||0),total:Number(total||0)};
}

export function planningFilterContextHtml(model,{esc=str}={}){
  return `<div class="planning-filter-context ${model.chips.length?'active':''}"><span><b>${model.visible}</b> de ${model.total} eventos</span>${model.chips.length?`<div>${model.chips.map(x=>`<button type="button" data-clear-plan-filter="${esc(x.key)}">${esc(x.label)} ×</button>`).join('')}</div>`:'<small>Sem filtros ativos</small>'}</div>`;
}
