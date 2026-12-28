'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nekoDesktop', {
  setupCode: () => ipcRenderer.invoke('neko:setup-code'),
  reportResponse: () => ipcRenderer.invoke('neko:report-response'),
});
