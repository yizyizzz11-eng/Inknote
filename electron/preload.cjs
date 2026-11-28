const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('inknote', {
  isElectron: true,
  platform: process.platform,
  openPdf: () => ipcRenderer.invoke('pdf:open'),
  openProject: () => ipcRenderer.invoke('project:open'),
  saveProject: (payload) => ipcRenderer.invoke('project:save', payload),
  exportPdf: (payload) => ipcRenderer.invoke('pdf:export', payload),
  exportPng: (payload) => ipcRenderer.invoke('png:export', payload),
  getInfo: () => ipcRenderer.invoke('app:info'),
  setTitle: (title) => ipcRenderer.invoke('app:set-title', title),
  showInFolder: (filePath) => ipcRenderer.invoke('app:show-in-folder', filePath),
  getLibrary: () => ipcRenderer.invoke('library:get'),
  chooseLibrary: () => ipcRenderer.invoke('library:choose'),
  openLibrary: () => ipcRenderer.invoke('library:open'),
  saveNote: (payload) => ipcRenderer.invoke('library:save-note', payload),
});
