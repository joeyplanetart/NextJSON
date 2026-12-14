const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('nextjson', {
  openFile: () => ipcRenderer.invoke('file:open'),
  saveFile: (content, name, format) => ipcRenderer.invoke('file:save', { content, name, format }),
  saveImage: (bytes, name, format) => ipcRenderer.invoke('image:save', { bytes, name, format }),
  copy: text => ipcRenderer.send('clipboard:write', text),
  startScrollshot: () => ipcRenderer.invoke('scrollshot:start'),
  scrollshotSources: () => ipcRenderer.invoke('scrollshot:sources'),
  stopScrollshot: () => ipcRenderer.invoke('scrollshot:stop'),
  showScrollshotOutline: (sourceId, area) => ipcRenderer.invoke('scrollshot:outline:show', sourceId, area),
  hideScrollshotOutline: () => ipcRenderer.invoke('scrollshot:outline:hide'),
  captureScrollshot: (sourceId, area) => ipcRenderer.invoke('scrollshot:capture', sourceId, area),
  copyScrollshot: bytes => ipcRenderer.invoke('scrollshot:copy', bytes),
  markScrollshotAccepted: count => ipcRenderer.send('scrollshot:accepted', count),
  onScrollshotShortcut: callback => {
    const listener = () => callback()
    ipcRenderer.on('scrollshot:capture-shortcut', listener)
    return () => ipcRenderer.removeListener('scrollshot:capture-shortcut', listener)
  },
  updateScrollshotControls: (capturing, count, busy) => ipcRenderer.send('scrollshot:control:state', { capturing, count, busy }),
  onScrollshotControlAction: callback => {
    const listener = (_event, action) => callback(action)
    ipcRenderer.on('scrollshot:control:action', listener)
    return () => ipcRenderer.removeListener('scrollshot:control:action', listener)
  },
  recordingSources: () => ipcRenderer.invoke('recording:sources'),
  recordingShortcutStatus: () => ipcRenderer.invoke('recording:shortcut-status'),
  onRecordingShortcut: callback => {
    const listener = () => callback()
    ipcRenderer.on('recording:shortcut', listener)
    return () => ipcRenderer.removeListener('recording:shortcut', listener)
  },
  selectRecordingArea: (sourceId, initialArea) => ipcRenderer.invoke('recording:select-area', sourceId, initialArea),
  showRecordingOutline: (sourceId, area) => ipcRenderer.invoke('recording:outline:show', sourceId, area),
  hideRecordingOutline: () => ipcRenderer.invoke('recording:outline:hide'),
  updateRecordingControls: (mode, seconds) => ipcRenderer.send('recording:control:state', { mode, seconds }),
  onRecordingControlAction: callback => {
    const listener = (_event, action) => callback(action)
    ipcRenderer.on('recording:control:action', listener)
    return () => ipcRenderer.removeListener('recording:control:action', listener)
  },
  openScreenPermission: () => ipcRenderer.invoke('recording:open-permission'),
  requestMicrophoneAccess: () => ipcRenderer.invoke('recording:microphone-access'),
  beginRecording: sourceId => ipcRenderer.invoke('recording:begin', sourceId),
  appendRecording: bytes => ipcRenderer.invoke('recording:append', bytes),
  finishRecording: () => ipcRenderer.invoke('recording:finish'),
  abortRecording: () => ipcRenderer.invoke('recording:abort'),
  revealRecording: () => ipcRenderer.invoke('recording:reveal'),
  recordingPreview: () => ipcRenderer.invoke('recording:preview'),
  exportRecordingMp4: selection => ipcRenderer.invoke('recording:export-mp4', selection),
  cancelRecordingExport: () => ipcRenderer.invoke('recording:export-cancel'),
  revealRecordingExport: () => ipcRenderer.invoke('recording:reveal-export'),
  onRecordingExportProgress: callback => {
    const listener = (_event, progress) => callback(progress)
    ipcRenderer.on('recording:export-progress', listener)
    return () => ipcRenderer.removeListener('recording:export-progress', listener)
  },
  localIpAddresses: () => ipcRenderer.invoke('ip:local'),
  lookupIp: ip => ipcRenderer.invoke('ip:lookup', ip),
  replayRequest: request => ipcRenderer.invoke('http:replay', request),
  repeatRequests: options => ipcRenderer.invoke('http:repeat', options),
  cancelRepeatRequests: () => ipcRenderer.invoke('http:repeat:cancel'),
  onRepeatProgress: callback => {
    const listener = (_event, progress) => callback(progress)
    ipcRenderer.on('http:repeat:progress', listener)
    return () => ipcRenderer.removeListener('http:repeat:progress', listener)
  },
  loadHttpVariables: () => ipcRenderer.invoke('http:variables:load'),
  saveHttpVariables: variables => ipcRenderer.invoke('http:variables:save', variables),
  transferState: () => ipcRenderer.invoke('transfer:state'),
  startTransfer: () => ipcRenderer.invoke('transfer:start'),
  stopTransfer: () => ipcRenderer.invoke('transfer:stop'),
  addTransferImage: (bytes, name) => ipcRenderer.invoke('transfer:add', { bytes, name }),
  readTransferImage: id => ipcRenderer.invoke('transfer:read', id),
  revealTransferImage: id => ipcRenderer.invoke('transfer:reveal', id),
  copyTransferImage: id => ipcRenderer.invoke('transfer:copy-image', id),
  readTransferEditSource: id => ipcRenderer.invoke('transfer:edit-source', id),
  copyAnnotatedImage: bytes => ipcRenderer.invoke('transfer:copy-annotated', bytes),
  onTransferUpdate: callback => {
    const listener = (_event, state) => callback(state)
    ipcRenderer.on('transfer:update', listener)
    return () => ipcRenderer.removeListener('transfer:update', listener)
  },
  onOpenShortcut: callback => {
    const listener = () => callback()
    ipcRenderer.on('app:open-shortcut', listener)
    return () => ipcRenderer.removeListener('app:open-shortcut', listener)
  },
  consumePendingTool: () => ipcRenderer.invoke('app:consume-open-tool'),
  onOpenTool: callback => {
    const listener = (_event, tool) => callback(tool)
    ipcRenderer.on('app:open-tool', listener)
    return () => ipcRenderer.removeListener('app:open-tool', listener)
  },
  trayInitialTool: () => ipcRenderer.invoke('tray:initial-tool'),
  onTraySelectTool: callback => {
    const listener = (_event, tool) => callback(tool)
    ipcRenderer.on('tray:select-tool', listener)
    return () => ipcRenderer.removeListener('tray:select-tool', listener)
  },
  hideTrayPanel: () => ipcRenderer.send('tray:hide'),
  openMainTool: tool => ipcRenderer.send('tray:open-main', tool),
})
