// Teclado dos separadores (WAI-ARIA), partilhado pela ficha da feira e pela página Dinheiro.
import assert from 'node:assert/strict';
import { tabFromKey } from '../public/modules/tab-keyboard.js';

const tabs = ['a', 'b', 'c'];
const ev = (key, tab) => {
  const e = {
    key,
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
    target: { closest: (sel) => (tab ? { dataset: { tabX: tab } } : null) },
  };
  return e;
};
const go = (key, tab) => {
  const e = ev(key, tab);
  return [tabFromKey(e, tabs, 'data-tab-x'), e.prevented];
};
assert.deepEqual(go('ArrowRight', 'a'), ['b', true]);
assert.deepEqual(go('ArrowRight', 'c'), ['a', true]);
assert.deepEqual(go('ArrowLeft', 'a'), ['c', true]);
assert.deepEqual(go('Home', 'b'), ['a', true]);
assert.deepEqual(go('End', 'a'), ['c', true]);
assert.deepEqual(go('x', 'a'), [null, false]);
assert.deepEqual(go('ArrowRight', null), [null, false]);
console.log('PASS tab-keyboard-smoke');

// Limpezas por separador da página Dinheiro: o separador novo corre as do anterior; a página regista uma só vez.
const { tabCleanups } = await import('../public/modules/money-page/shell.js');
{
  const log = [];
  const parent = {
    registered: 0,
    onCleanup(fn) {
      this.registered++;
      this.fn = fn;
    },
  };
  const bin = tabCleanups(parent);
  bin.add(() => log.push('t1-a'));
  bin.add(() => log.push('t1-b'));
  bin.run(); // mudou de separador
  assert.deepEqual(log, ['t1-a', 't1-b']);
  bin.add(() => log.push('t2'));
  bin.run();
  assert.deepEqual(log, ['t1-a', 't1-b', 't2'], 'cada limpeza corre uma vez');
  bin.add(() => log.push('t3'));
  parent.fn(); // a página fecha
  assert.equal(log.at(-1), 't3');
  assert.equal(parent.registered, 1, 'a página só regista uma limpeza');
}
console.log('PASS tab-cleanups');
