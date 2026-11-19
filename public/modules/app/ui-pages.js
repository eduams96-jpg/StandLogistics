// Instâncias das páginas carregadas à vez (getUiPage) e o seu ciclo de vida.
import { clearUiModuleCache, loadUiModule } from '../lazy-ui.js';

const uiPageInstances = new Map();
function trimUiPages() {
  while (uiPageInstances.size > 6) {
    const e = [...uiPageInstances].find((x) => x[0] !== 'operationalRuntime');
    if (!e) break;
    uiPageInstances.delete(e[0]);
    clearUiModuleCache(e[0]);
    Promise.resolve(e[1])
      .then((x) => x?.dispose?.())
      .catch(() => {});
  }
}
export async function getUiPage(moduleName, factoryName, makeCtx) {
  let pending = uiPageInstances.get(moduleName);
  if (pending) {
    uiPageInstances.delete(moduleName);
    uiPageInstances.set(moduleName, pending);
  } else {
    pending = loadUiModule(moduleName)
      .then(async (mod) => {
        const factory = mod[factoryName];
        if (typeof factory !== 'function') throw new Error(`missing_ui_factory:${factoryName}`);
        return factory(await makeCtx());
      })
      .catch((error) => {
        uiPageInstances.delete(moduleName);
        throw error;
      });
    uiPageInstances.set(moduleName, pending);
    trimUiPages();
  }
  return pending;
}
export function callLoadedUiPage(moduleName, method, ...args) {
  const pending = uiPageInstances.get(moduleName);
  if (pending)
    Promise.resolve(pending)
      .then((page) => page?.[method]?.(...args))
      .catch(() => {});
}
export function disposeUiPages() {
  const pending = [...uiPageInstances.values()];
  uiPageInstances.clear();
  clearUiModuleCache();
  for (const p of pending)
    Promise.resolve(p)
      .then((page) => page?.dispose?.())
      .catch(() => {});
}
