import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const tmp = path.join(import.meta.dirname, '.tmp-native-recovery'),
  root = path.join(tmp, 'program'),
  data = path.join(tmp, 'data'),
  updates = path.join(tmp, 'updates'),
  marker = path.join(tmp, 'marker.json');
fs.rmSync(tmp, { recursive: true, force: true });
for (const dir of [root, data, updates]) fs.mkdirSync(dir, { recursive: true });
const helper = path.join(import.meta.dirname, '../desktop/bin/StandLogisticsDesktopUpdater.exe');
function journal(phase, snapshot) {
  const tx = {
    root,
    snapshot,
    stage: root + '.update.tmp',
    previous: root + '.update.previous',
    from: '0.41.0',
    to: '0.41.1',
    phase,
    helperPid: 2147483647,
    helperPath: helper,
    at: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(updates, 'update-transaction.jsonl'), JSON.stringify(tx) + '\n{truncated');
  fs.writeFileSync(marker, '{}');
}
const env = {
  ...process.env,
  STAND_UPDATE_DIR: updates,
  STAND_DATA_DIR: data,
  STAND_DESKTOP_UPDATE_MARKER: marker,
};
const run = () => {
  const r = spawnSync(helper, ['--mode', 'recover', '--root', root, '--no-restart'], { env, timeout: 15000 });
  assert.equal(r.status, 0);
};
try {
  fs.writeFileSync(path.join(root, 'sentinel'), 'old program');
  fs.writeFileSync(path.join(data, 'personal'), 'user data');
  const snapshot = path.join(updates, 'rollback', 'snapshot');
  fs.mkdirSync(path.dirname(snapshot), { recursive: true });
  fs.cpSync(root, snapshot, { recursive: true });
  journal('swapping', snapshot);
  fs.renameSync(root, root + '.update.previous');
  run();
  assert.equal(fs.readFileSync(path.join(root, 'sentinel'), 'utf8'), 'old program');
  assert(!fs.existsSync(marker));
  journal('applied', snapshot);
  fs.writeFileSync(path.join(root, 'sentinel'), 'half updated');
  run();
  assert.equal(fs.readFileSync(path.join(root, 'sentinel'), 'utf8'), 'old program');
  assert.equal(fs.readFileSync(path.join(data, 'personal'), 'utf8'), 'user data');
  console.log(
    'PASS native recovery of missing root, partial installation, truncated journal and marker cleanup',
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
