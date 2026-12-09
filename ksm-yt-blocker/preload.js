const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ytBlockerAPI', {
  getStatus: () => ipcRenderer.invoke('get-status'),
  toggleBlock: (enable) => ipcRenderer.invoke('toggle-block', enable),
  hideWindow: () => ipcRenderer.invoke('hide-window'),
  onStatusChanged: (cb) => ipcRenderer.on('status-changed', (_e, data) => cb(data))
});
