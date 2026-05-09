const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  sendState: (state) => ipcRenderer.send('timer-state', state),

  onAction: (callback) => {
    ipcRenderer.on('action', (_event, data) => callback(data));
  },

  onRequestState: (callback) => {
    ipcRenderer.on('request-state', () => callback());
  },

  isElectron: true,
});
