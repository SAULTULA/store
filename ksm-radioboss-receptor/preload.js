const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('receptorAPI', {
    loadConfig: () => ipcRenderer.invoke('load-config'),
    saveConfig: (cfg) => ipcRenderer.invoke('save-config', cfg),
    rbRequest: (payload) => ipcRenderer.invoke('rb-request', payload)
});

