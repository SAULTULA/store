const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    selectDirectory: () => ipcRenderer.invoke('select-directory'),
    selectArtifact: () => ipcRenderer.invoke('select-artifact'),
    getProjects: () => ipcRenderer.invoke('get-projects'),
    runBuild: (data) => ipcRenderer.send('run-build', data),
    onBuildLog: (callback) => ipcRenderer.on('build-log', (_event, value) => callback(value)),
    onBuildFinished: (callback) => ipcRenderer.on('build-finished', (event, result) => callback(result)),
    addCustomProject: () => ipcRenderer.invoke('add-custom-project'),
    getGithubConfig: () => ipcRenderer.invoke('get-github-config'),
    saveGithubConfig: (config) => ipcRenderer.invoke('save-github-config', config),
    publishRelease: (payload) => ipcRenderer.invoke('publish-release', payload)
});
