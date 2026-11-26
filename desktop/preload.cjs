'use strict';
const { contextBridge, ipcRenderer } = require('electron');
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
});
