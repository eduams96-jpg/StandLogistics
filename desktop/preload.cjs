'use strict';
const { contextBridge, ipcRenderer, webFrame } = require('electron');
contextBridge.exposeInMainWorld('standDesktop', {
  info: () => ipcRenderer.invoke('desktop:info'),
  dataDirInfo: () => ipcRenderer.invoke('desktop:data-dir-info'),
  chooseDataDir: () => ipcRenderer.invoke('desktop:choose-data-dir'),
  openData: () => ipcRenderer.invoke('desktop:open-data'),
  openExternal: (url) => ipcRenderer.invoke('desktop:open-external', url),
  showLoginFile: () => ipcRenderer.invoke('desktop:show-login-file'),
  openAttachment: (url) => ipcRenderer.invoke('desktop:open-attachment', url),
  savePdf: (html, suggestedName) => ipcRenderer.invoke('desktop:save-pdf', html, suggestedName),
  openEmailDraft: (eml, filename) => ipcRenderer.invoke('desktop:open-email-draft', eml, filename),
  savePack: (bytes, fairName, personName) =>
    ipcRenderer.invoke('desktop:save-pack', bytes, fairName, personName),
  refocus: () => ipcRenderer.invoke('desktop:refocus'),
});
// v0.93 (1.13): no Windows, depois de um alert/confirm/prompt nativo a janela fica sem teclado (o campo tem
// o foco mas não recebe o que se escreve) até se mudar de janela. Depois de cada um, o processo principal
// devolve o foco do sistema à janela.
const REFOCUS_DIALOGS = `(() => {
  for (const k of ['alert', 'confirm', 'prompt']) {
    const native = window[k];
    if (typeof native !== 'function' || native.slRefocus) continue;
    const wrapped = function (...args) {
      try {
        return native.apply(window, args);
      } finally {
        window.standDesktop?.refocus?.();
      }
    };
    wrapped.slRefocus = true;
    window[k] = wrapped;
  }
})();`;
webFrame?.executeJavaScript?.(REFOCUS_DIALOGS);
