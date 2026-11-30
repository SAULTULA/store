const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('receptorAPI', {
    getLicenseStatus: () => ipcRenderer.invoke('get-license-status'),
    activateLicense: (key) => ipcRenderer.invoke('activate-license', key),
    openExternal: (url) => ipcRenderer.invoke('open-external', url),
    loadConfig: () => ipcRenderer.invoke('load-config'),
    saveConfig: (cfg) => ipcRenderer.invoke('save-config', cfg),
    rbRequest: (payload) => ipcRenderer.invoke('rb-request', payload)
});
