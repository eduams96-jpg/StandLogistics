import fs from 'node:fs';
import {normalizeTableState,tableToolsHtml} from '../public/modules/table-tools.js';
import {csvFromRows,xlsFromRows,exportableColumns} from '../public/modules/table-export.js';
import {dueMatches,rfqBulkPlan,invoiceStatusPlan} from '../public/modules/procurement-ops.js';
import {RFQ_COLUMNS,INVOICE_COLUMNS,rfqTable,invoiceTable} from '../public/modules/procurement-tables.js';

const app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const procurementUi=fs.readFileSync(new URL('../public/modules/procurement-ui.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/styles/table-tools.css',import.meta.url),'utf8');
const esc=x=>String(x??'');

const rfqState=normalizeTableState(RFQ_COLUMNS,{visible:['service','fair','due','status','actions'],sortKey:'due'});
const tools=tableToolsHtml({tableKey:'procurement-rfq',columns:RFQ_COLUMNS,state:rfqState});
for(const token of ['data-table-export="csv"','data-table-export="xls"','data-view-save'])if(!tools.includes(token))throw new Error('table export control missing '+token);
if(exportableColumns(RFQ_COLUMNS,rfqState).some(x=>x.id==='actions'))throw new Error('actions must not be exported');
const csv=csvFromRows(['Serviço','Feira'],[['Hotel;VIP','Expo "Norte"']]);
if(!csv.startsWith('\uFEFF')||!csv.includes('"Hotel;VIP"')||!csv.includes('"Expo ""Norte"""'))throw new Error('csv encoding regression');
if(!xlsFromRows(['A'],[['<x>']]).includes('&lt;x&gt;'))throw new Error('xls escaping regression');

if(!dueMatches('2026-09-21','overdue','2026-09-22'))throw new Error('overdue filter failed');
if(!dueMatches('2026-09-29','7','2026-09-22')||dueMatches('2026-09-30','7','2026-09-22'))throw new Error('7 day window failed');
if(!dueMatches('','none','2026-09-22'))throw new Error('missing due filter failed');

const safe=rfqBulkPlan({id:'r1',status:'Aberto'},'delete');if(!safe.allowed||!safe.delete)throw new Error('safe RFQ delete failed');
const protectedPlan=rfqBulkPlan({id:'r2',status:'Adjudicado',costId:'c1',awardedSupplierId:'s1'},'delete');if(protectedPlan.allowed)throw new Error('awarded RFQ deletion must be protected');
if(rfqBulkPlan({id:'r3',status:'Adjudicado',costId:'c1'},'open').allowed)throw new Error('awarded RFQ reopen must be protected');
if(rfqBulkPlan({id:'r4',status:'Aberto'},'close').patch.status!=='Fechado')throw new Error('RFQ close plan failed');

const inv={id:'i1',number:'FT1',amount:120,adjudicatedAmount:100,status:'Recebida'},cost={id:'c1',amount:100,costStage:'Adjudicado'};
const paid=invoiceStatusPlan(inv,cost,'paid');if(paid.invoice.status!=='Paga'||paid.cost.costStage!=='Gasto'||paid.cost.amount!==120||paid.cost.invoiceId!=='i1')throw new Error('invoice paid sync failed');
const received=invoiceStatusPlan({...inv,status:'Paga'},paid.cost,'received');if(received.cost.costStage!=='Adjudicado'||received.cost.amount!==100||received.cost.invoiceId!=='')throw new Error('invoice reopen sync failed');

const rfq=rfqTable([{id:'r1',service:'Hotel',fairId:'f1',supplierIds:['s1'],status:'Aberto'}],{esc,euro:x=>`${x}€`,fmtDate:esc,fairMap:new Map([['f1',{name:'Expo'}]]),supplierMap:new Map([['s1',{name:'Hotel'}]]),state:rfqState,canEdit:true,selected:new Set(['r1'])});
if(!rfq.includes('data-bulk-select="r1"')||!rfq.includes('data-bulk-select-all'))throw new Error('RFQ bulk selection missing');
const invState=normalizeTableState(INVOICE_COLUMNS,{}, {sortKey:'due'});
const invoice=invoiceTable([{id:'i1',number:'FT1',amount:120,status:'Recebida',fairId:'f1',supplierId:'s1'}],{esc,euro:x=>`${x}€`,fmtDate:esc,fairMap:new Map([['f1',{name:'Expo'}]]),supplierMap:new Map([['s1',{name:'Hotel'}]]),costMap:new Map(),state:invState,canEdit:true,selected:new Set(['i1'])});
if(!invoice.includes('data-bulk-select="i1"')||!invoice.includes('data-bulk-select-all'))throw new Error('invoice bulk selection missing');

for(const token of ['rfqBulkHost','invoiceBulkHost','rfqFair','rfqSupplier','rfqDue','invoiceFair','invoiceSupplier','invoiceDue','exportRoot:\'#rfqTable\'','exportRoot:\'#invoiceTable\'','invoiceStatusPlan'])if(!procurementUi.includes(token))throw new Error('v0.39.7 procurement integration missing '+token);
for(const token of ['.table-export-tools','.toolbar.procurement-filters','.filter-count'])if(!css.includes(token))throw new Error('v0.39.7 css missing '+token);
console.log('PASS',JSON.stringify({bulkProcurement:true,advancedFilters:true,viewExport:true,costSync:true}));
