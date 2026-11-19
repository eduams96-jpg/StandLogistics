import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { markerState } = createRequire(import.meta.url)('../app/update-recovery.cjs'),
  dir = path.join(import.meta.dirname, '.tmp-marker-recovery'),
  marker = path.join(dir, 'marker.json');
fs.mkdirSync(dir, { recursive: true });
try {
  fs.writeFileSync(marker, JSON.stringify({ helperPid: 2147483647 }));
  assert.equal(markerState(marker, dir, { recover: true }).busy, false);
  assert(!fs.existsSync(marker));
  fs.writeFileSync(marker, JSON.stringify({ helperPid: process.pid }));
  assert.equal(markerState(marker, dir, { recover: true }).busy, true);
  assert(fs.existsSync(marker));
  fs.writeFileSync(
    path.join(dir, 'update-transaction.jsonl'),
    JSON.stringify({ root: 'program', helperPid: 2147483647, phase: 'applied' }) + '\n{truncated',
  );
  assert.equal(markerState(marker, dir, { recover: true }).recoveryNeeded, true);
  assert(fs.existsSync(marker));
  console.log('PASS stale marker cleanup, live helper exclusion and interrupted journal detection');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
