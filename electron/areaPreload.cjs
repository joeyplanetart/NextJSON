const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('areaPicker', {
  complete: region => ipcRenderer.send('recording:area:complete', region),
})
