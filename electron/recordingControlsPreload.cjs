const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('recordingControls', {
  action: name => ipcRenderer.send('recording:control:action', name),
  onState: callback => ipcRenderer.on('recording:control:state', (_event, state) => callback(state)),
})
