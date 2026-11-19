import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-preflight-interruption');
assert(tmp.startsWith(path.join(root, 'tests') + path.sep));
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const run = (script, env) =>
  spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: root, env, encoding: 'utf8' });
try {
  for (const phase of ['moved-database', 'copied-database']) {
    const data = path.join(tmp, phase, 'data'),
      env = {
        ...process.env,
        STAND_DATA_DIR: data,
        STAND_BACKUP_DIR: path.join(tmp, phase, 'backups'),
        STAND_DISABLE_EXTERNAL_BACKUP: '1',
      };
    let r = run(
      `const m=await import('./app/db.mjs');const fs=await import('node:fs');const {createHash}=await import('node:crypto');m.upsertRecord('fair',{id:'f',name:'Healthy backup'});fs.writeFileSync(m.FILES_DIR+'/file.txt','healthy attachment');m.db.prepare('INSERT INTO attachments(id,entity_type,entity_id,file_name,size,sha256,relative_path,created_at) VALUES(?,?,?,?,?,?,?,?)').run('a','fair','f','file.txt',18,createHash('sha256').update('healthy attachment').digest('hex'),'file.txt',new Date().toISOString());await m.backupNow('interruption');m.db.close();`,
      env,
    );
    assert.equal(r.status, 0, r.stderr);
    fs.writeFileSync(path.join(data, 'stand-logistics.db'), 'corrupt database');
    fs.writeFileSync(path.join(data, 'files', 'file.txt'), 'original corrupted-state file');
    r = run(
      `import fs from 'node:fs';import path from 'node:path';import {verifyBackupDirectory} from './app/backup-verification.mjs';for(const name of fs.readdirSync(process.env.STAND_BACKUP_DIR)){const check=verifyBackupDirectory(path.join(process.env.STAND_BACKUP_DIR,name));if(!check.ok)throw Error(JSON.stringify(check))}`,
      env,
    );
    assert.equal(r.status, 0, r.stderr);
    const interception =
      phase === 'moved-database'
        ? `const rename=fs.renameSync;fs.renameSync=(a,b)=>{const r=rename(a,b);if(a===path.join(data,'stand-logistics.db'))process.exit(77);return r};`
        : `const copy=fs.copyFileSync;fs.copyFileSync=(a,b)=>{const r=copy(a,b);if(b===path.join(data,'stand-logistics.db'))process.exit(77);return r};`;
    r = run(
      `import fs from 'node:fs';import path from 'node:path';const data=process.env.STAND_DATA_DIR;${interception}await import('./app/preflight.mjs');`,
      env,
    );
    assert.equal(r.status, 77, r.stdout + r.stderr);
    assert(fs.existsSync(path.join(data, 'preflight-recovery.json')));
    r = spawnSync(process.execPath, ['app/preflight.mjs'], { cwd: root, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert(!fs.existsSync(path.join(data, 'preflight-recovery.json')));
    r = run(
      `const m=await import('./app/db.mjs');const fs=await import('node:fs');if(m.getRecord('fair','f').name!=='Healthy backup'||fs.readFileSync(m.FILES_DIR+'/file.txt','utf8')!=='healthy attachment')throw Error('incomplete recovery');m.db.close();`,
      env,
    );
    assert.equal(r.status, 0, r.stderr);
    const archives = fs.readdirSync(path.join(data, 'recovery'));
    assert.equal(archives.length, 1);
    const saved = path.join(data, 'recovery', archives[0]);
    assert.equal(fs.readFileSync(path.join(saved, 'stand-logistics.db'), 'utf8'), 'corrupt database');
    assert.equal(
      fs.readFileSync(path.join(saved, 'files', 'file.txt'), 'utf8'),
      'original corrupted-state file',
    );
  }
  console.log(
    'PASS',
    JSON.stringify({
      processInterruptedAfterDatabaseMove: true,
      processInterruptedAfterDatabaseCopy: true,
      completePairRecovered: true,
      previousStateRetained: true,
    }),
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
