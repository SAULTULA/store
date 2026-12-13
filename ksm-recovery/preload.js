const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('recoveryAPI', {
  listDrives: () => ipcRenderer.invoke('list-drives'),
  scanQuick: (driveLetter) => ipcRenderer.invoke('scan-quick', driveLetter),
  scanDeep: (opts) => ipcRenderer.invoke('scan-deep', opts),
  stopDeep: () => ipcRenderer.invoke('stop-deep'),
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  recoverFiles: (payload) => ipcRenderer.invoke('recover-files', payload),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  onDeepProgress: (cb) => ipcRenderer.on('deep-progress', (_e, data) => cb(data))
});
