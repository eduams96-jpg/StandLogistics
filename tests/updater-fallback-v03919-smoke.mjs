import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),server=fs.readFileSync(path.join(root,'app','server.mjs'),'utf8');
assert.match(server,/desktop','bin','StandLogisticsDesktopUpdater\.exe/);assert.ok(server.indexOf("desktop','bin','StandLogisticsDesktopUpdater.exe")<server.indexOf("launcher','StandLogisticsUpdater.exe"));
assert.ok(fs.existsSync(path.join(root,'desktop','bin','StandLogisticsDesktopUpdater.exe')),'bundled updater missing');
console.log('PASS',JSON.stringify({bundledUpdaterFallback:true,legacyFallbackPreserved:true}));
