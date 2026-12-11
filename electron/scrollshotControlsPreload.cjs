const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('scrollshotControls', {
  action: name => ipcRenderer.send('scrollshot:control:action', name),
  onState: callback => ipcRenderer.on('scrollshot:control:state', (_event, state) => callback(state)),
})
