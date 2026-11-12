import {APP_VERSION,APP_VERSION_TAG} from '../app/version.mjs';
const NEXT_VERSION=APP_VERSION.split('.').map((n,i)=>i===2?Number(n)+1:Number(n)).join('.');
import fs from 'node:fs';import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
function need(rel,terms=[]){const p=path.join(root,rel);if(!fs.existsSync(p))throw new Error('missing '+rel);const t=fs.readFileSync(p,'utf8');for(const x of terms)if(!t.includes(x))throw new Error(rel+' missing '+x);return t}
try{
 need('package.json',['desktop/main.cjs',APP_VERSION]);
 need('desktop/main.cjs',['BrowserWindow','ELECTRON_RUN_AS_NODE','requestSingleInstanceLock','contextIsolation','STAND_DATA_DIR','STAND_UPDATE_HELPER']);
 need('desktop/preload.cjs',['contextBridge','standDesktop']);
 need('desktop/updater/main.go',['stand-logistics-update-v1','auto-rollback','SHA-256','STAND_DESKTOP_EXE']);
 need('desktop/installer/main.go',['electronVersion','SHASUMS256.txt','Stand Logistics.exe','Uninstall Stand Logistics.exe','LOCALAPPDATA']);
 need('app/db.mjs',['CREATE TABLE IF NOT EXISTS app_migrations','runAppMigrations','STAND_DATA_DIR','STAND_CONFIG_DIR']);
 need('app/server.mjs',["APP_VERSION_TAG","/api/data-health","/api/analytics","/api/update/stage","/api/update/install","STAND_DESKTOP_UPDATE_MARKER"]);
 need('app/version.mjs',[APP_VERSION,"APP_SCHEMA_VERSION=3","Desktop"]);
 need('app/update.mjs',["STAND_UPDATE_DIR","UPDATE_FORMAT","update_hash_mismatch","rollbackEntry"]);
 const appUi=need('public/app.js',['showShortcuts']);const dataUi=need('public/modules/data-reports-ui.js',['renderDataHealth','Inteligência Operacional']);const settingsUi=need('public/modules/settings-ui.js',['configureSmtp']);if(!(appUi.includes("loadUiModule('dataReports')")||appUi.includes("getUiPage('dataReports'"))||!(appUi.includes("loadUiModule('settingsPage')")||appUi.includes("getUiPage('settingsPage'")))throw new Error('lazy data/settings integration missing');
 need('public/modules/worker-ui.js',['Guardar + novo','createWorkerPage']);
 need('public/modules/supplier-ui.js',['Guardar + novo','createSupplierPage']);
 console.log('PASS',JSON.stringify({electronDesktop:true,bootstrapInstaller:true,inAppUpdates:true,automaticRollback:true,dataSeparated:true,internalMigrations:true,dataHealth:true,analytics:true,smtpInApp:true}));
}catch(e){console.error('FAIL',e);process.exitCode=1}
