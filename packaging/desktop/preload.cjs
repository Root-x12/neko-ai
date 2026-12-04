'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nekoDesktop', {
  setupCode: () => ipcRenderer.invoke('neko:setup-code'),
});
