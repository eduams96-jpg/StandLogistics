import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '..'),
  dir = path.join(root, 'public', 'modules');
const files = fs
  .readdirSync(dir)
  .filter((x) => x.endsWith('.js'))
  .sort();
const noop = () => {};
const ctx = new Proxy(
  {},
  {
    get(_t, p) {
      if (p === 'getUser') return () => ({ role: 'admin' });
      if (p === 'getDesktopLocalMode') return () => true;
      if (p === 'api') return async () => ({ items: [], ok: true });
      if (p === 'loadUiModule') return async () => ({});
      if (p === 'file64') return async () => Buffer.from('test').toString('base64');
      return noop;
    },
  },
);
let factories = 0;
for (const file of files) {
  const mod = await import(
    pathToFileURL(path.join(dir, file)).href + `?integrity=${Date.now()}-${Math.random()}`
  );
  for (const [name, fn] of Object.entries(mod))
    if (typeof fn === 'function' && /^create[A-Z]/.test(name)) {
      factories++;
      try {
        fn(ctx);
      } catch (e) {
        throw new Error(`${file}:${name}: ${e.message}`);
      }
    }
}
const settings = await import(
  pathToFileURL(path.join(dir, 'settings-ui.js')).href + '?update-flow=' + Date.now()
);
let picked = 0,
  staged = 0,
  navigated = '';
const fakeInput = {
  value: 'x',
  click() {
    picked++;
  },
};
const ui = settings.createSettingsPage({
  $: (sel) => (sel === '#updatePackageFile' ? fakeInput : null),
  $$: () => [],
  api: async (p, opt) => {
    if (p === '/update/stage') {
      staged++;
      if (opt?.json?.fileName !== 'test.slupdate') throw new Error('wrong update file');
      return { summary: { version: '0.40.3' } };
    }
    return {};
  },
  bytes: noop,
  esc: String,
  fmtDate: noop,
  modal: noop,
  closeModal: noop,
  toast: noop,
  go: async (p) => {
    navigated = p;
  },
  file64: async () => Buffer.from('{}').toString('base64'),
  logout: noop,
  getUser: () => ({ role: 'admin' }),
  getDesktopLocalMode: () => true,
});
if (typeof ui.chooseUpdatePackage !== 'function' || typeof ui.stageSelectedUpdate !== 'function')
  throw new Error('update UI bridge missing');
await ui.chooseUpdatePackage();
if (picked !== 1) throw new Error('update picker did not open');
await ui.stageSelectedUpdate({ name: 'test.slupdate' });
if (staged !== 1 || navigated !== 'settings') throw new Error('update stage UI flow broken');
console.log(
  'PASS',
  JSON.stringify({ modules: files.length, factories, updatePicker: true, updateStage: true }),
);
