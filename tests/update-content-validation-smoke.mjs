import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const tmp = path.resolve(import.meta.dirname, '.tmp-content-validation');
fs.mkdirSync(tmp, { recursive: true });
process.env.STAND_UPDATE_DIR = path.join(tmp, 'updates');
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
const { stageUpdatePackage, readStagedUpdate } = await import('../app/update.mjs');
const content = Buffer.from('x'),
  future = '9.0.0',
  base = {
    format: 'stand-logistics-update-v1',
    product: 'Stand Logistics',
    version: future,
    schemaVersion: 3,
    files: [
      {
        path: 'docs/content.txt',
        size: 1,
        sha256: createHash('sha256').update(content).digest('hex'),
        dataBase64: 'eA==',
      },
    ],
    remove: [],
  };
const stage = (p) =>
  stageUpdatePackage({
    fileName: 'validation.slupdate',
    dataBase64: Buffer.from(JSON.stringify(p)).toString('base64'),
  });
try {
  stage(base);
  const before = readStagedUpdate(),
    bytes = fs.readFileSync(before.packagePath);
  let cases = 0;
  for (const payload of ['eA==ignored', 'eA', 'eA===', 'eA==\n', 'eB==', ' eA==']) {
    const p = structuredClone(base);
    p.files[0].dataBase64 = payload;
    assert.throws(
      () => stage(p),
      /update_invalid_base64/,
      'Malformed encoding accepted: ' + JSON.stringify(payload),
    );
    assert.deepEqual(readStagedUpdate(), before);
    assert.deepEqual(fs.readFileSync(before.packagePath), bytes);
    cases++;
  }
  const bad = structuredClone(base);
  bad.files[0].dataBase64 = 42;
  assert.throws(() => stage(bad), /update_invalid_base64/);
  cases++;
  const empty = structuredClone(base);
  empty.files[0] = {
    path: 'docs/empty.txt',
    size: 0,
    sha256: createHash('sha256').update(Buffer.alloc(0)).digest('hex'),
    dataBase64: '',
  };
  assert(stage(empty));
  console.log(
    'PASS',
    JSON.stringify({ rejectedCases: cases, validStagedPackagePreserved: true, emptyFilesAccepted: true }),
  );
} finally {
  assert(tmp.startsWith(path.resolve(import.meta.dirname) + path.sep));
  fs.rmSync(tmp, { recursive: true, force: true });
}
