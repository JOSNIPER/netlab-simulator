const { contextBridge, ipcRenderer } = require('electron');

// Minimal bridge: let the renderer ask for a save-reminder before the window closes.
contextBridge.exposeInMainWorld('netlabBridge', {
  onRequestClose: (cb) => ipcRenderer.on('netlab:request-close', () => cb()),
  allowExit: () => ipcRenderer.send('netlab:allow-exit'),
});