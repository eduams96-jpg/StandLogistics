import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';

const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(
    root,
    'tests',
    process.env.STAND_STRESS_RETAIN === '1' ? '.tmp-heavy-ui' : '.tmp-stress-3y',
  );
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
process.env.STAND_BACKUP_DIR = path.join(tmp, 'backups');
process.env.STAND_LOGIN_FILE = path.join(tmp, 'login.txt');
process.env.STAND_DISABLE_EXTERNAL_BACKUP = '1';
const mod = await import(`../app/db.mjs?stress=${Date.now()}`);
const { db, FILES_DIR, upsertRecord, deleteRecord, backupNow, restoreBackup, diagnostics } = mod;
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const start = performance.now();
const ids = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}${String(i + 1).padStart(4, '0')}`);
const workers = ids('w', 150),
  suppliers = ids('s', 80),
  fairs = ids('f', 108);
let projects = [],
  travels = [],
  tasks = [],
  requirements = [],
  costs = [];
try {
  for (const [i, id] of workers.entries())
    upsertRecord('worker', {
      id,
      name: `Trabalhador ${String(i + 1).padStart(3, '0')}`,
      role: i % 4 === 0 ? 'Eletricista' : 'Montador',
      workerType: i % 5 === 0 ? 'Externo' : 'Interno',
      company: i % 5 === 0 ? `Parceiro ${i % 12}` : 'Quality Impact LDA',
      ccNumber: `CC${i + 1}`,
      ccExpiry: `${2028 + (i % 3)}-12-31`,
      archived: i % 37 === 0,
    });
  for (const [i, id] of suppliers.entries())
    upsertRecord('supplier', {
      id,
      name: `Fornecedor ${String(i + 1).padStart(3, '0')}`,
      categories: [i % 3 === 0 ? 'Hotel' : i % 3 === 1 ? 'Transportadora' : 'Viagens'],
      rating: (i % 5) + 1,
      preferred: i % 11 === 0,
      archived: false,
    });
  for (const [i, fid] of fairs.entries()) {
    const year = 2026 + Math.floor(i / 36),
      m = (i % 12) + 1,
      d = 2 + (Math.floor(i / 12) % 3) * 8,
      startDate = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      eventDay = Math.min(d + 2, 27),
      endDay = Math.min(d + 4, 28);
    upsertRecord('fair', {
      id: fid,
      name: `Feira ${year}-${String((i % 36) + 1).padStart(2, '0')}`,
      city: ['Porto', 'Lisboa', 'Madrid', 'Barcelona', 'Paris', 'Milão'][i % 6],
      country: i % 6 < 2 ? 'Portugal' : i % 6 < 4 ? 'Espanha' : i % 6 === 4 ? 'França' : 'Itália',
      state: i < 18 ? 'Concluída' : 'Em preparação',
      buildStart: startDate,
      eventStart: `${year}-${String(m).padStart(2, '0')}-${String(eventDay).padStart(2, '0')}`,
      eventEnd: `${year}-${String(m).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`,
      dismantleEnd: `${year}-${String(m).padStart(2, '0')}-${String(Math.min(endDay + 1, 28)).padStart(2, '0')}`,
      isClosed: i < 18,
    });
    for (let j = 0; j < 3; j++) {
      const pid = `p_${i}_${j}`;
      projects.push(pid);
      upsertRecord('project', {
        id: pid,
        fairId: fid,
        projectName: `Stand ${i + 1}.${j + 1}`,
        client: `Cliente ${(i * 3 + j) % 70}`,
        hall: String((j % 5) + 1),
        stand: `${String.fromCharCode(65 + j)}${20 + (i % 50)}`,
      });
    }
    const assigned = [];
    for (let j = 0; j < 14; j++) {
      const wid = workers[(i * 7 + j) % workers.length];
      assigned.push(wid);
      upsertRecord('fair_team', {
        id: `tm_${i}_${j}`,
        fairId: fid,
        workerId: wid,
        role: j % 3 === 0 ? 'Responsável' : 'Montagem',
      });
    }
    for (let j = 0; j < 6; j++) {
      const tid = `tr_${i}_${j}`;
      travels.push(tid);
      const pids = assigned.slice(j % 5, (j % 5) + 8),
        status = {};
      pids.forEach((w, k) => (status[w] = k % 4 === 0 ? 'Por tratar' : 'Confirmada / Emitida'));
      upsertRecord('travel', {
        id: tid,
        fairId: fid,
        projectId: projects[projects.length - 1 - (j % 3)],
        supplierId: suppliers[(i + j) % suppliers.length],
        type: j % 2 ? 'Voo Volta' : 'Voo Ida',
        date: startDate,
        company: `Companhia ${j % 4}`,
        workerIds: pids,
        passengerStatus: status,
      });
    }
    upsertRecord('accommodation', {
      id: `a_${i}`,
      fairId: fid,
      supplierId: suppliers[(i * 2) % suppliers.length],
      hotel: `Hotel ${i % 25}`,
      checkin: startDate,
      checkout: `${year}-${String(m).padStart(2, '0')}-${String(Math.min(endDay + 2, 28)).padStart(2, '0')}`,
      workerIds: assigned.slice(0, 13),
    });
    upsertRecord('truck', {
      id: `tk_${i}`,
      fairId: fid,
      supplierId: suppliers[(i * 3) % suppliers.length],
      company: `Transportadora ${i % 15}`,
      date: startDate,
      driver: `Motorista ${i % 20}`,
    });
    for (let j = 0; j < 28; j++) {
      const id = `task_${i}_${j}`;
      tasks.push(id);
      upsertRecord('task', {
        id,
        fairId: fid,
        title: `Tarefa ${j + 1}`,
        state: j % 6 === 0 ? 'Concluído' : 'Por fazer',
        due: startDate,
      });
    }
    for (let j = 0; j < 14; j++) {
      const id = `req_${i}_${j}`;
      requirements.push(id);
      upsertRecord('requirement', {
        id,
        fairId: fid,
        title: `Requisito ${j + 1}`,
        state: j % 5 === 0 ? 'Concluído' : 'Por tratar',
        due: startDate,
      });
    }
    for (let j = 0; j < 6; j++)
      upsertRecord('budget', {
        id: `b_${i}_${j}`,
        fairId: fid,
        projectId: projects[projects.length - 1 - (j % 3)],
        category: ['Hotel', 'Viagens', 'Transporte', 'Mão de obra', 'Outro', 'Aluguer'][j],
        amount: 1000 + j * 600,
      });
    for (let j = 0; j < 20; j++) {
      const id = `c_${i}_${j}`;
      costs.push(id);
      upsertRecord('cost', {
        id,
        fairId: fid,
        projectId: projects[projects.length - 1 - (j % 3)],
        supplierId: suppliers[(i + j) % suppliers.length],
        category: ['Hotel', 'Viagens', 'Transporte', 'Outro'][j % 4],
        description: `Custo ${j + 1}`,
        amount: 250 + (j % 7) * 137,
        costStage: j % 3 === 0 ? 'Adjudicado' : 'Gasto',
        vendor: `Fornecedor ${((i + j) % 80) + 1}`,
      });
    }
    for (let j = 0; j < 4; j++)
      upsertRecord('contact', {
        id: `ct_${i}_${j}`,
        fairId: fid,
        name: `Contacto ${j + 1}`,
        email: `c${i}_${j}@example.test`,
      });
    for (let j = 0; j < 3; j++)
      upsertRecord('occurrence', {
        id: `oc_${i}_${j}`,
        fairId: fid,
        type: 'Logística',
        description: `Ocorrência ${j + 1}`,
        date: startDate,
      });
    if (i < 18)
      upsertRecord('fair_archive', {
        id: `ar_${i}`,
        fairId: fid,
        closedAt: `2026-12-${String((i % 20) + 1).padStart(2, '0')}T12:00:00Z`,
        snapshot: { fair: { id: fid, name: `Feira fechada ${i + 1}` }, projects: [], travel: [], costs: [] },
        finalSummary: { projects: 3, workers: 14, budget: 12000, committed: 9000, spent: 7000 },
      });
  }
  for (let i = 0; i < 450; i++)
    upsertRecord('document', {
      id: `doc_${i}`,
      workerId: workers[i % workers.length],
      type: i % 2 ? 'Formação Segurança' : 'Cartão Europeu',
      expiry: `${2027 + (i % 3)}-${String((i % 12) + 1).padStart(2, '0')}-20`,
      state: 'Completo',
    });
  // physical files + metadata
  for (let i = 0; i < 30; i++) {
    const fid = fairs[i],
      dir = path.join(FILES_DIR, 'fair', fid);
    fs.mkdirSync(dir, { recursive: true });
    const buf = Buffer.from(`stress-file-${i}-` + 'x'.repeat(2048 + i));
    const rel = path.join('fair', fid, `att_${i}.txt`);
    fs.writeFileSync(path.join(FILES_DIR, rel), buf);
    db.prepare(
      `INSERT INTO attachments(id,fair_id,entity_type,entity_id,category,file_name,mime_type,size,sha256,relative_path,archived,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      `att_${i}`,
      fid,
      'fair',
      fid,
      'Stress',
      `att_${i}.txt`,
      'text/plain',
      buf.length,
      hash(buf),
      rel,
      0,
      new Date().toISOString(),
    );
  }
  const seedMs = Math.round(performance.now() - start),
    clean = diagnostics();
  if (!clean.ok)
    throw new Error('clean dataset diagnostics failed ' + JSON.stringify(clean.issues.slice(0, 5)));
  const baseline = { ...clean.counts, attachments: clean.attachments };
  const keyFile = path.join(FILES_DIR, 'fair', fairs[0], 'att_0.txt'),
    keyHash = hash(fs.readFileSync(keyFile));
  const b0 = performance.now(),
    backup = await backupNow('3-year-stress'),
    backupMs = Math.round(performance.now() - b0),
    backupName = path.basename(backup.folder);
  // dirty/malformed data should be caught
  upsertRecord('project', { id: 'dirty_project', fairId: 'missing_fair', projectName: 'Órfão' });
  upsertRecord('fair_team', { id: 'dirty_team', fairId: fairs[0], workerId: 'missing_worker' });
  upsertRecord('invoice', { id: 'dirty_invoice', fairId: fairs[0], costId: 'missing_cost', amount: 99 });
  upsertRecord('worker', { id: 'dirty_dup', name: 'Trabalhador 002', archived: false });
  db.prepare(
    `INSERT INTO attachments(id,fair_id,entity_type,entity_id,category,file_name,mime_type,size,sha256,relative_path,archived,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    'dirty_att',
    fairs[0],
    'fair',
    fairs[0],
    'Dirty',
    'missing.pdf',
    'application/pdf',
    10,
    'deadbeef',
    path.join('fair', fairs[0], 'missing.pdf'),
    0,
    new Date().toISOString(),
  );
  const dirty = diagnostics();
  if (dirty.issues.length < 4 || dirty.warnings.length < 1)
    throw new Error('dirty diagnostics missed expected problems');
  deleteRecord('project', 'dirty_project');
  deleteRecord('fair_team', 'dirty_team');
  deleteRecord('invoice', 'dirty_invoice');
  deleteRecord('worker', 'dirty_dup');
  db.prepare(`DELETE FROM attachments WHERE id='dirty_att'`).run();
  const cleaned = diagnostics();
  if (!cleaned.ok) throw new Error('cleanup diagnostics failed');
  // destroy part of data and file, then restore exact backup
  db.prepare(`DELETE FROM records WHERE type IN ('task','requirement','cost','travel')`).run();
  fs.rmSync(keyFile, { force: true });
  const r0 = performance.now(),
    restored = await restoreBackup(backupName, 'stress-user'),
    restoreMs = Math.round(performance.now() - r0);
  if (!restored.diagnostics.ok) throw new Error('restore diagnostics failed');
  const after = diagnostics();
  for (const [k, v] of Object.entries(baseline))
    if ((after.counts[k] || 0) !== v && k !== 'attachments')
      throw new Error(`count mismatch ${k}: ${after.counts[k]} vs ${v}`);
  if (after.attachments !== baseline.attachments) throw new Error('attachment count mismatch');
  if (hash(fs.readFileSync(keyFile)) !== keyHash) throw new Error('restored file hash mismatch');
  // close/reopen lifecycle after restore
  const f = mod.getRecord('fair', fairs[30]);
  upsertRecord('fair_archive', {
    id: 'lifecycle_archive',
    fairId: f.id,
    closedAt: new Date().toISOString(),
    snapshot: { fair: f },
    finalSummary: { projects: 3, workers: 14 },
  });
  upsertRecord('fair', { ...f, state: 'Concluída', isClosed: true });
  upsertRecord('fair', {
    ...mod.getRecord('fair', f.id),
    state: 'Em preparação',
    isClosed: false,
    reopenedAt: new Date().toISOString(),
  });
  if (mod.getRecord('fair', f.id).isClosed) throw new Error('reopen failed');
  const totalMs = Math.round(performance.now() - start),
    report = {
      workers: 150,
      fairs: 108,
      projects: 324,
      team: 1512,
      travels: 648,
      tasks: 3024,
      requirements: 1512,
      budgets: 648,
      costs: 2160,
      documents: 450,
      attachments: 30,
      seedMs,
      backupMs,
      restoreMs,
      totalMs,
      dirtyIssues: dirty.issues.length,
      dirtyWarnings: dirty.warnings.length,
      finalDiagnostics: after.ok,
      backupRestoreCounts: true,
      fileHashRestored: true,
      closeReopen: true,
    };
  fs.writeFileSync(
    path.join(root, 'tests', 'STRESS-3-YEARS-v0.31.7-Lite.json'),
    JSON.stringify(report, null, 2),
  );
  console.log('PASS', JSON.stringify(report));
} catch (e) {
  console.error('FAIL', e);
  process.exitCode = 1;
} finally {
  try {
    db.close();
  } catch {}
  if (process.env.STAND_STRESS_RETAIN !== '1')
    setTimeout(() => fs.rmSync(tmp, { recursive: true, force: true }), 100);
}
