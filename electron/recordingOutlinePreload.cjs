const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('recordingOutline', {
  onState: callback => ipcRenderer.on('recording:outline:state', (_event, mode) => callback(mode)),
})
