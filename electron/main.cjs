const { app, BrowserWindow, clipboard, desktopCapturer, dialog, globalShortcut, ipcMain, Menu, nativeImage, safeStorage, screen, session, shell, systemPreferences, Tray } = require('electron')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { createTransferSession } = require('./transferServer.cjs')
const { saveUniqueImage } = require('./transferFiles.cjs')
const { jpegOrientation, stripPngExif, transforms } = require('./imageOrientation.cjs')
const { replayRequest } = require('./replayRequest.cjs')
const { repeatRequests } = require('./repeatRequest.cjs')
const { localAddresses, lookupIp } = require('./ipLookup.cjs')
const { createRecordingStore } = require('./recordingStore.cjs')
const { matchDisplaySources } = require('./recordingDisplays.cjs')
const { controlBounds, crossesSelectionBorder, insideControlBounds } = require('./recordingControls.cjs')
const { createRecordingPreview } = require('./recordingPreview.cjs')
const { trimRange, normalizeWebm, exportMp4 } = require('./recordingExport.cjs')

const isDev = !app.isPackaged
const execFileAsync = promisify(execFile)
const variablesFile = () => path.join(app.getPath('userData'), 'http-variables.bin')
const repeatControllers = new Map()
const recordingStore = createRecordingStore(() => app.getPath('downloads'))
const selectedCaptureSources = new Map()
const recordingOutlines = new Map()
const scrollshotOutlines = new Map()
const scrollshotOutlineVersions = new Map()
const scrollshotControlStates = new Map()
const outlineVersions = new Map()
const recordingControlStates = new Map()
const recordingPreview = createRecordingPreview()
const recordingExports = new Map()
const exportedRecordings = new Map()
const ffmpegBinary = () => require('ffmpeg-static').replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`)
let areaPicker = null
let recordingShortcutRegistered = false
const RECORDING_SHORTCUT = 'CommandOrControl+Shift+9'
const SCROLLSHOT_SHORTCUT = 'CommandOrControl+Shift+8'
let scrollshotOwner = null
let mainWindow = null
let tray = null
let pendingTool = null
let trayPanel = null
let trayMenu = null
let panelTool = 'screenrecord'
let recordingOwner = null
const menuTools = new Set(['screenrecord', 'scrollshot', 'transfer'])

function showTrayPanel(tool) {
  if (tool && !menuTools.has(tool)) return
  if (tool) panelTool = tool
  if (!trayPanel || trayPanel.isDestroyed()) {
    trayPanel = new BrowserWindow({
      width: 680, height: 760, minWidth: 680, minHeight: 500,
      show: false, frame: false, resizable: false, skipTaskbar: true,
      backgroundColor: '#10151e',
      webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
    })
    const panel = trayPanel
    const owner = panel.webContents.id
    if (isDev) void panel.loadURL('http://localhost:5173/?tray=1')
    else void panel.loadFile(path.join(__dirname, '../dist/index.html'), { query: { tray: '1' } })
    panel.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) void shell.openExternal(url); return { action: 'deny' } })
    panel.webContents.on('will-navigate', event => event.preventDefault())
    panel.on('closed', () => {
      if (trayPanel === panel) trayPanel = null
      stopScrollshot(owner); hideScrollshotOutline(owner); hideRecordingOutline(owner)
      selectedCaptureSources.delete(owner); void recordingStore.abort(owner)
      if (recordingOwner === owner) recordingOwner = null
    })
  } else if (tool && !trayPanel.webContents.isLoading()) trayPanel.webContents.send('tray:select-tool', tool)
  const anchor = tray?.getBounds() || { x: 0, y: 0, width: 20, height: 20 }
  const workArea = screen.getDisplayNearestPoint({ x: anchor.x + anchor.width / 2, y: anchor.y + anchor.height / 2 }).workArea
  const bounds = trayPanel.getBounds()
  const width = Math.min(bounds.width, workArea.width)
  const height = Math.min(bounds.height, workArea.height)
  trayPanel.setBounds({ x: Math.round(Math.max(workArea.x, Math.min(anchor.x + anchor.width / 2 - width / 2, workArea.x + workArea.width - width))), y: Math.round(Math.max(workArea.y, Math.min(anchor.y + anchor.height + 5, workArea.y + workArea.height - height))), width, height })
  trayPanel.show()
  trayPanel.focus()
}

function openToolFromMenu(tool) {
  if (!menuTools.has(tool)) return
  let win = mainWindow
  if (!win || win.isDestroyed()) {
    pendingTool = tool
    win = createWindow()
  } else if (win.webContents.isLoading()) {
    pendingTool = tool
  } else {
    win.webContents.send('app:open-tool', tool)
  }
  if (win.isMinimized()) win.restore()
  if (!win.isVisible()) win.show()
  win.focus()
}

function refreshTrayMenu() {
  if (!tray || tray.isDestroyed()) return
  const sharing = transfer.state().active
  trayMenu = Menu.buildFromTemplate([
    { label: '屏幕录制', click: () => showTrayPanel('screenrecord') },
    { label: '滚动截图', click: () => showTrayPanel('scrollshot') },
    { label: '手机互传', click: () => showTrayPanel('transfer') },
    { type: 'separator' },
    { label: sharing ? '手机互传：共享中' : '手机互传：未开启', enabled: false },
    ...(sharing ? [{ label: '停止手机互传', click: () => { void transfer.stop() } }] : []),
    { type: 'separator' },
    { label: '打开 NextJSON', click: () => { const win = mainWindow && !mainWindow.isDestroyed() ? mainWindow : createWindow(); if (win.isMinimized()) win.restore(); win.show(); win.focus() } },
    { label: '退出 NextJSON', click: () => app.quit() },
  ])
}

function stopScrollshot(owner) {
  if (scrollshotOwner !== owner) return
  scrollshotOwner = null
  globalShortcut.unregister(SCROLLSHOT_SHORTCUT)
  app.dock?.setBadge('')
  scrollshotControlStates.set(owner, { capturing: false, count: 0, busy: false })
  hideScrollshotOutline(owner)
}

function hideScrollshotOutline(owner) {
  scrollshotOutlineVersions.set(owner, (scrollshotOutlineVersions.get(owner) || 0) + 1)
  const current = scrollshotOutlines.get(owner)
  scrollshotOutlines.delete(owner)
  if (current && !current.window.isDestroyed()) current.window.close()
  if (current?.controls && !current.controls.isDestroyed()) current.controls.close()
}

function scrollshotControlBounds(display, area, workArea) {
  const left = display.x + area.x * display.width
  const top = display.y + area.y * display.height
  const right = display.x + (area.x + area.width) * display.width
  const width = 108, height = 142, gap = 9, margin = 5
  let x = Math.round(right + gap)
  if (x + width > workArea.x + workArea.width - margin) x = Math.round(left - width - gap)
  if (x < workArea.x + margin) x = Math.round(Math.min(workArea.x + workArea.width - width - margin, right - width - 12))
  return { x, y: Math.round(Math.max(workArea.y + margin, Math.min(workArea.y + workArea.height - height - margin, top))), width, height }
}

function closeAreaPicker(result = null) {
  const picker = areaPicker
  if (!picker) return
  areaPicker = null
  for (const window of picker.windows) if (!window.isDestroyed()) window.close()
  picker.resolve(result)
}

function hideRecordingOutline(owner) {
  outlineVersions.set(owner, (outlineVersions.get(owner) || 0) + 1)
  const current = recordingOutlines.get(owner)
  recordingOutlines.delete(owner)
  if (current && !current.window.isDestroyed()) current.window.close()
  if (current?.controls && !current.controls.isDestroyed()) current.controls.close()
}

function validRecordingArea(area) {
  return area && ['x', 'y', 'width', 'height'].every(key => typeof area[key] === 'number' && Number.isFinite(area[key])) && area.x >= 0 && area.y >= 0 && area.width > 0 && area.height > 0 && area.x + area.width <= 1.001 && area.y + area.height <= 1.001
}
const transfer = createTransferSession(state => {
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send('transfer:update', state)
  refreshTrayMenu()
}, async (bytes, name) => {
  try { return await saveUniqueImage(app.getPath('downloads'), bytes, name) }
  catch (cause) {
    const error = new Error(`无法保存到下载文件夹：${cause.message}`)
    error.saveFailed = true
    throw error
  }
})

async function decodeIncomingImage(item) {
  const orientation = item.type === 'image/jpeg' ? jpegOrientation(item.bytes) : 1
  let image = orientation === 1 ? nativeImage.createFromBuffer(item.bytes) : nativeImage.createEmpty()
  if (!image.isEmpty()) return image
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nextjson-copy-'))
  try {
    const source = path.join(tempDir, path.basename(item.name))
    const output = path.join(tempDir, 'normalized.png')
    await fs.writeFile(source, item.bytes)
    await execFileAsync('/usr/bin/sips', [...(transforms[orientation] || []), '-s', 'format', 'png', source, '--out', output], { timeout: 15_000 })
    image = nativeImage.createFromBuffer(stripPngExif(await fs.readFile(output)))
  } catch { throw new Error('无法按照片方向读取图片，请尝试先转换为 PNG') }
  finally { await fs.rm(tempDir, { recursive: true, force: true }) }
  if (image.isEmpty()) throw new Error('此图片格式无法编辑，请先转换为 PNG 或 JPG')
  return image
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 600,
    title: 'NextJSON',
    backgroundColor: '#10141d',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 17 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  })
  mainWindow = win
  const webContentsId = win.webContents.id

  if (isDev) win.loadURL('http://localhost:5173')
  else win.loadFile(path.join(__dirname, '../dist/index.html'))

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', event => event.preventDefault())

  win.webContents.on('before-input-event', (event, input) => {
    if (input.meta && input.key.toLowerCase() === 'o') {
      event.preventDefault()
      win.webContents.send('app:open-shortcut')
    }
  })
  win.webContents.on('did-start-navigation', (_event, _details) => { stopScrollshot(webContentsId); hideScrollshotOutline(webContentsId); selectedCaptureSources.delete(webContentsId); hideRecordingOutline(webContentsId); void recordingStore.abort(webContentsId) })
  win.on('closed', () => { if (mainWindow === win) mainWindow = null; if (recordingOwner === webContentsId) recordingOwner = null; stopScrollshot(webContentsId); hideScrollshotOutline(webContentsId); scrollshotControlStates.delete(webContentsId); repeatControllers.get(webContentsId)?.abort(); recordingExports.get(webContentsId)?.abort(); recordingPreview.closeOwner(webContentsId); selectedCaptureSources.delete(webContentsId); hideRecordingOutline(webContentsId); recordingControlStates.delete(webContentsId); exportedRecordings.delete(webContentsId); void recordingStore.abort(webContentsId); if (areaPicker?.owner === webContentsId) closeAreaPicker() })
  return win
}

app.whenReady().then(() => {
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    const window = BrowserWindow.getAllWindows().find(item => request.frame && item.webContents.mainFrame.processId === request.frame.processId && item.webContents.mainFrame.routingId === request.frame.routingId)
    const sourceId = window && selectedCaptureSources.get(window.webContents.id)
    if (!sourceId || !request.videoRequested) { callback(null); return }
    desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } })
      .then(sources => { const source = sources.find(item => item.id === sourceId); callback(source ? { video: source } : null) }, () => callback(null))
  })
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'NextJSON', submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'quit' }] },
    { label: '编辑', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: '视图', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }] },
  ]))
  ipcMain.handle('app:consume-open-tool', event => {
    if (event.sender !== mainWindow?.webContents) return null
    const tool = pendingTool
    pendingTool = null
    return tool
  })
  ipcMain.handle('tray:initial-tool', event => event.sender === trayPanel?.webContents ? panelTool : null)
  ipcMain.on('tray:hide', event => { if (event.sender === trayPanel?.webContents) trayPanel.hide() })
  ipcMain.on('tray:open-main', (_event, tool) => { openToolFromMenu(menuTools.has(tool) ? tool : 'screenrecord'); trayPanel?.hide() })
  if (process.platform === 'darwin') {
    const icon = nativeImage.createFromPath(path.join(__dirname, 'trayTemplate@2x.png'))
    icon.setTemplateImage(true)
    tray = new Tray(icon)
    tray.setToolTip('NextJSON 工具集')
    tray.on('click', () => showTrayPanel())
    tray.on('right-click', () => { if (trayMenu) tray.popUpContextMenu(trayMenu) })
    refreshTrayMenu()
  }
  recordingShortcutRegistered = globalShortcut.register(RECORDING_SHORTCUT, () => {
    const win = (recordingOwner && BrowserWindow.getAllWindows().find(item => item.webContents.id === recordingOwner)) || (trayPanel && !trayPanel.isDestroyed() ? trayPanel : mainWindow)
    if (!win) return
    if (!recordingOwner) {
      if (win.isMinimized()) win.restore()
      if (!win.isVisible()) win.show()
    }
    if (win.webContents.isLoading()) win.webContents.once('did-finish-load', () => win.webContents.send('recording:shortcut'))
    else win.webContents.send('recording:shortcut')
  })
  app.on('will-quit', () => { globalShortcut.unregister(RECORDING_SHORTCUT); globalShortcut.unregister(SCROLLSHOT_SHORTCUT); recordingPreview.close(); void transfer.stop(); tray?.destroy(); tray = null })
  ipcMain.handle('file:open', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: '数据文件', extensions: ['json', 'yaml', 'yml', 'xml', 'txt'] }, { name: '所有文件', extensions: ['*'] }] })
    if (result.canceled || !result.filePaths[0]) return null
    const filePath = result.filePaths[0]
    return { name: path.basename(filePath), content: await fs.readFile(filePath, 'utf8') }
  })
  ipcMain.handle('file:save', async (_event, { content, name, format }) => {
    const extension = { json: 'json', yaml: 'yaml', xml: 'xml' }[format] || 'json'
    const result = await dialog.showSaveDialog({ defaultPath: name || `data.${extension}`, filters: [{ name: format?.toUpperCase() || 'JSON', extensions: [extension] }] })
    if (result.canceled || !result.filePath) return false
    await fs.writeFile(result.filePath, content, 'utf8')
    return true
  })
  ipcMain.handle('image:save', async (_event, { bytes, name, format }) => {
    const extension = { jpeg: 'jpg', png: 'png', webp: 'webp' }[format]
    if (!extension || !(bytes instanceof Uint8Array) || bytes.byteLength === 0 || bytes.byteLength > 200 * 1024 * 1024) throw new Error('无效的图片数据')
    const result = await dialog.showSaveDialog({ defaultPath: path.basename(name || `image.${extension}`), filters: [{ name: format.toUpperCase(), extensions: [extension] }] })
    if (result.canceled || !result.filePath) return false
    await fs.writeFile(result.filePath, Buffer.from(bytes))
    return true
  })
  ipcMain.on('clipboard:write', (_event, text) => clipboard.writeText(text))
  ipcMain.handle('recording:sources', async () => {
    const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 180 } })
    return { permission: process.platform === 'darwin' ? systemPreferences.getMediaAccessStatus('screen') : 'granted', sources: sources.map(source => ({ id: source.id, name: source.name, kind: source.id.startsWith('screen:') ? 'screen' : 'window', displayId: source.display_id || '', thumbnail: source.thumbnail.toDataURL() })) }
  })
  ipcMain.handle('scrollshot:sources', async () => {
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 640, height: 360 } })
    return { permission: process.platform === 'darwin' ? systemPreferences.getMediaAccessStatus('screen') : 'granted', sources: sources.map(source => ({ id: source.id, name: source.name, kind: 'screen', displayId: source.display_id || '', thumbnail: source.thumbnail.toDataURL() })) }
  })
  ipcMain.handle('recording:shortcut-status', () => recordingShortcutRegistered)
  ipcMain.handle('scrollshot:start', event => {
    if (process.platform !== 'darwin') throw new Error('滚动截图目前仅支持 macOS')
    if (scrollshotOwner != null && scrollshotOwner !== event.sender.id) throw new Error('已有滚动截图正在进行')
    if (scrollshotOwner == null && !globalShortcut.register(SCROLLSHOT_SHORTCUT, () => {
      BrowserWindow.getAllWindows().find(win => win.webContents.id === scrollshotOwner)?.webContents.send('scrollshot:capture-shortcut')
    })) throw new Error('⌘⇧8 已被其他应用占用，无法开始采集')
    scrollshotOwner = event.sender.id
    return true
  })
  ipcMain.handle('scrollshot:outline:show', async (event, sourceId, area) => {
    if (process.platform !== 'darwin' || typeof sourceId !== 'string' || !sourceId.startsWith('screen:') || !validRecordingArea(area)) throw new Error('截图区域无效')
    const owner = event.sender.id
    const key = `${sourceId}:${area.x}:${area.y}:${area.width}:${area.height}`
    const existing = scrollshotOutlines.get(owner)
    if (existing?.key === key && !existing.window.isDestroyed() && !existing.controls.isDestroyed()) { existing.window.showInactive(); existing.controls.showInactive(); return true }
    hideScrollshotOutline(owner)
    const version = scrollshotOutlineVersions.get(owner)
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
    if (scrollshotOutlineVersions.get(owner) !== version) return false
    const match = matchDisplaySources(screen.getAllDisplays(), sources).find(item => item.source.id === sourceId)
    if (!match) throw new Error('无法定位截图屏幕，请重新框选')
    const bounds = match.display.bounds
    const overlay = new BrowserWindow({
      x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height,
      frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, focusable: false,
      fullscreenable: false, hasShadow: false, backgroundColor: '#00000000', show: false,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
    })
    overlay.setAlwaysOnTop(true, 'screen-saver')
    overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    overlay.setIgnoreMouseEvents(true, { forward: true })
    const controls = new BrowserWindow({
      ...scrollshotControlBounds(bounds, area, match.display.workArea),
      frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true,
      fullscreenable: false, hasShadow: false, backgroundColor: '#00000000', show: false,
      webPreferences: { preload: path.join(__dirname, 'scrollshotControlsPreload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
    })
    controls.setAlwaysOnTop(true, 'screen-saver')
    controls.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    scrollshotOutlines.set(owner, { window: overlay, controls, key })
    overlay.on('closed', () => { if (scrollshotOutlines.get(owner)?.window === overlay) hideScrollshotOutline(owner) })
    controls.on('closed', () => { if (scrollshotOutlines.get(owner)?.controls === controls) hideScrollshotOutline(owner) })
    try {
      await Promise.all([
        overlay.loadFile(path.join(__dirname, 'scrollshotOutline.html'), { query: Object.fromEntries(['x', 'y', 'width', 'height'].map(field => [field, String(area[field])])) }),
        controls.loadFile(path.join(__dirname, 'scrollshotControls.html')),
      ])
      if (scrollshotOutlineVersions.get(owner) === version && !overlay.isDestroyed() && !controls.isDestroyed()) {
        controls.webContents.send('scrollshot:control:state', scrollshotControlStates.get(owner) || { capturing: false, count: 0, busy: false })
        overlay.showInactive()
        controls.showInactive()
      }
      return scrollshotOutlineVersions.get(owner) === version
    } catch (cause) { if (scrollshotOutlines.get(owner)?.window === overlay) hideScrollshotOutline(owner); throw cause }
  })
  ipcMain.handle('scrollshot:outline:hide', event => { hideScrollshotOutline(event.sender.id); return true })
  ipcMain.handle('scrollshot:stop', event => { stopScrollshot(event.sender.id); hideScrollshotOutline(event.sender.id); return true })
  ipcMain.on('scrollshot:control:state', (event, state) => {
    if (!state || typeof state.capturing !== 'boolean' || typeof state.busy !== 'boolean' || !Number.isSafeInteger(state.count) || state.count < 0 || state.count > 20) return
    scrollshotControlStates.set(event.sender.id, state)
    const controls = scrollshotOutlines.get(event.sender.id)?.controls
    if (controls && !controls.isDestroyed() && !controls.webContents.isLoading()) controls.webContents.send('scrollshot:control:state', state)
  })
  ipcMain.on('scrollshot:control:action', (event, action) => {
    const entry = [...scrollshotOutlines.entries()].find(([, value]) => value.controls?.webContents === event.sender)
    if (!entry || !['start', 'capture', 'finish', 'close'].includes(action)) return
    const [owner] = entry
    const state = scrollshotControlStates.get(owner) || { capturing: false, count: 0, busy: false }
    if (state.busy || (action === 'start' && state.capturing) || (action === 'capture' && !state.capturing) || (action === 'finish' && (!state.capturing || !state.count))) return
    if (action === 'close') hideScrollshotOutline(owner)
    BrowserWindow.getAllWindows().find(win => win.webContents.id === owner)?.webContents.send('scrollshot:control:action', action)
  })
  ipcMain.on('scrollshot:accepted', (event, count) => {
    if (scrollshotOwner === event.sender.id && Number.isSafeInteger(count) && count >= 0 && count <= 20) app.dock?.setBadge(count ? String(count) : '')
  })
  ipcMain.handle('scrollshot:capture', async (event, sourceId, area) => {
    if (scrollshotOwner !== event.sender.id) throw new Error('请先开始滚动截图')
    if (typeof sourceId !== 'string' || !sourceId.startsWith('screen:') || !validRecordingArea(area)) throw new Error('截图区域无效')
    const outlineEntry = scrollshotOutlines.get(event.sender.id)
    const outline = outlineEntry?.window
    const controls = outlineEntry?.controls
    if (outline && !outline.isDestroyed()) {
      outline.hide()
      if (controls && !controls.isDestroyed()) controls.hide()
      await new Promise(resolve => setTimeout(resolve, 150))
    }
    try {
      const displays = screen.getAllDisplays()
      const maxWidth = Math.max(...displays.map(display => Math.ceil(display.bounds.width * display.scaleFactor)))
      const maxHeight = Math.max(...displays.map(display => Math.ceil(display.bounds.height * display.scaleFactor)))
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: maxWidth, height: maxHeight } })
      const match = matchDisplaySources(displays, sources).find(item => item.source.id === sourceId)
      if (!match) throw new Error('截图屏幕已改变，请重新框选')
      const image = match.source.thumbnail
      if (image.isEmpty()) throw new Error('无法读取屏幕画面，请检查屏幕录制权限')
      const size = image.getSize()
      const x = Math.floor(area.x * size.width)
      const y = Math.floor(area.y * size.height)
      const width = Math.min(size.width - x, Math.ceil(area.width * size.width))
      const height = Math.min(size.height - y, Math.ceil(area.height * size.height))
      if (width < 80 || height < 120) throw new Error('截图区域太小，请重新框选')
      return image.crop({ x, y, width, height }).toPNG()
    } finally {
      if (scrollshotOwner === event.sender.id && outline && !outline.isDestroyed()) outline.showInactive()
      if (scrollshotOwner === event.sender.id && controls && !controls.isDestroyed()) controls.showInactive()
    }
  })
  ipcMain.handle('scrollshot:copy', (_event, bytes) => {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 8 || bytes.byteLength > 200 * 1024 * 1024) throw new Error('长图数据无效或过大')
    if (!Buffer.from(bytes.subarray(0, 8)).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error('长图必须为 PNG')
    const image = nativeImage.createFromBuffer(Buffer.from(bytes))
    if (image.isEmpty()) throw new Error('无法读取长图')
    const size = image.getSize()
    if (size.width * size.height > 75_000_000) throw new Error('长图像素过多，无法复制')
    clipboard.writeImage(image)
    if (clipboard.readImage().isEmpty()) throw new Error('无法写入系统剪贴板')
    return size
  })
  ipcMain.handle('recording:select-area', async (event, sourceId, initialArea) => {
    if (areaPicker) throw new Error('已有区域框选正在进行')
    if (typeof sourceId !== 'string' || !sourceId.startsWith('screen:')) throw new Error('请先选择整块屏幕')
    if (initialArea != null && !validRecordingArea(initialArea)) throw new Error('原录制区域无效')
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
    const source = sources.find(item => item.id === sourceId)
    if (!source) throw new Error('屏幕已断开，请刷新列表')
    const displays = screen.getAllDisplays()
    const matched = matchDisplaySources(displays, sources)
    if (matched.length !== displays.length || !matched.some(item => item.source.id === sourceId)) throw new Error('无法对应所有屏幕与显示器，请刷新列表或重新连接显示器')
    const windows = matched.map(({ display }) => {
      const overlay = new BrowserWindow({
        x: display.bounds.x, y: display.bounds.y, width: display.bounds.width, height: display.bounds.height,
        frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, fullscreenable: false,
        hasShadow: false, backgroundColor: '#00000000', show: false,
        webPreferences: { preload: path.join(__dirname, 'areaPreload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
      })
      overlay.setAlwaysOnTop(true, 'screen-saver')
      overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      return overlay
    })
    const sourceByContents = new Map(windows.map((window, index) => [window.webContents.id, matched[index].source.id]))
    const result = new Promise(resolve => { areaPicker = { owner: event.sender.id, windows, sourceByContents, resolve } })
    windows.forEach(window => window.on('closed', () => { if (areaPicker?.windows.includes(window)) closeAreaPicker() }))
    try {
      await Promise.all(windows.map((window, index) => window.loadFile(path.join(__dirname, 'areaOverlay.html'), {
        query: matched[index].source.id === sourceId && initialArea
          ? Object.fromEntries(['x', 'y', 'width', 'height'].map(field => [field, String(initialArea[field])]))
          : {},
      })))
      for (const window of windows) window.showInactive()
      const activeWindow = windows.find((window, index) => matched[index].source.id === sourceId)
      activeWindow?.focus()
      return await result
    } catch (error) { closeAreaPicker(); throw error }
  })
  ipcMain.on('recording:area:complete', (event, region) => {
    if (!areaPicker) return
    const sourceId = areaPicker.sourceByContents.get(event.sender.id)
    if (!sourceId) return
    closeAreaPicker(validRecordingArea(region) ? { sourceId, rect: region } : null)
  })
  ipcMain.handle('recording:outline:show', async (event, sourceId, area) => {
    const owner = event.sender.id
    if (typeof sourceId !== 'string' || !sourceId.startsWith('screen:') || !validRecordingArea(area)) throw new Error('录制区域无效')
    const activeSource = selectedCaptureSources.get(owner)
    if (activeSource && activeSource !== sourceId) throw new Error('录制来源与区域不一致')
    const key = `${sourceId}:${area.x}:${area.y}:${area.width}:${area.height}`
    const existing = recordingOutlines.get(owner)
    if (existing?.key === key && !existing.window.isDestroyed()) return true
    hideRecordingOutline(owner)
    const version = outlineVersions.get(owner)
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
    if (outlineVersions.get(owner) !== version) return false
    const match = matchDisplaySources(screen.getAllDisplays(), sources).find(item => item.source.id === sourceId)
    if (!match) throw new Error('无法定位录制屏幕，请重新框选')
    const bounds = match.display.bounds
    const outline = new BrowserWindow({
      x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height,
      frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, focusable: false,
      fullscreenable: false, hasShadow: false, backgroundColor: '#00000000', show: false,
      webPreferences: { preload: path.join(__dirname, 'recordingOutlinePreload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
    })
    outline.setAlwaysOnTop(true, 'screen-saver')
    outline.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    outline.setIgnoreMouseEvents(true, { forward: true })
    const { layout: _layout, ...controlPosition } = controlBounds(bounds, area, match.display.workArea)
    const controls = new BrowserWindow({
      ...controlPosition, frame: false, transparent: true, alwaysOnTop: true,
      skipTaskbar: true, fullscreenable: false, hasShadow: false, show: false,
      backgroundColor: '#00000000',
      webPreferences: { preload: path.join(__dirname, 'recordingControlsPreload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
    })
    controls.setAlwaysOnTop(true, 'screen-saver')
    controls.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    recordingOutlines.set(owner, { window: outline, controls, key })
    controls.on('closed', () => { if (recordingOutlines.get(owner)?.controls === controls) hideRecordingOutline(owner) })
    try {
      await Promise.all([
        outline.loadFile(path.join(__dirname, 'recordingOutline.html'), { query: Object.fromEntries(['x', 'y', 'width', 'height'].map(field => [field, String(area[field])])) }),
        controls.loadFile(path.join(__dirname, 'recordingControls.html')),
      ])
      if (outlineVersions.get(owner) !== version || outline.isDestroyed() || controls.isDestroyed()) return false
      controls.webContents.send('recording:control:state', recordingControlStates.get(owner) || { mode: 'idle', seconds: 0 })
      outline.webContents.send('recording:outline:state', recordingControlStates.get(owner)?.mode || 'idle')
      outline.showInactive()
      controls.showInactive()
      let useInsidePosition = false
      const correctControlPosition = () => {
        if (outline.isDestroyed() || controls.isDestroyed() || recordingOutlines.get(owner)?.controls !== controls) return
        const actualOutline = outline.getContentBounds()
        const { layout: _nextLayout, ...position } = useInsidePosition
          ? insideControlBounds(actualOutline, area, match.display.workArea)
          : controlBounds(actualOutline, area, match.display.workArea)
        const current = controls.getBounds()
        if (['x', 'y', 'width', 'height'].some(key => Math.abs(current[key] - position[key]) > 1)) controls.setBounds(position)
        const placed = controls.getBounds()
        if (crossesSelectionBorder(actualOutline, area, placed) || Math.abs(placed.x - position.x) > 2 || Math.abs(placed.y - position.y) > 2) {
          useInsidePosition = true
          const { layout: _insideLayout, ...insidePosition } = insideControlBounds(actualOutline, area, match.display.workArea)
          controls.setBounds(insidePosition)
        }
      }
      correctControlPosition()
      setTimeout(correctControlPosition, 120)
      return true
    } catch (error) {
      if (recordingOutlines.get(owner)?.window === outline) hideRecordingOutline(owner)
      throw error
    }
  })
  ipcMain.handle('recording:outline:hide', event => { hideRecordingOutline(event.sender.id); return true })
  ipcMain.on('recording:control:state', (event, state) => {
    if (!state || !['idle', 'starting', 'recording', 'paused', 'saving'].includes(state.mode) || !Number.isSafeInteger(state.seconds) || state.seconds < 0) return
    recordingControlStates.set(event.sender.id, state)
    const controls = recordingOutlines.get(event.sender.id)?.controls
    if (controls && !controls.isDestroyed() && !controls.webContents.isLoading()) controls.webContents.send('recording:control:state', state)
    const outline = recordingOutlines.get(event.sender.id)?.window
    if (outline && !outline.isDestroyed() && !outline.webContents.isLoading()) outline.webContents.send('recording:outline:state', state.mode)
  })
  ipcMain.on('recording:control:action', (event, action) => {
    const entry = [...recordingOutlines.entries()].find(([, value]) => value.controls?.webContents === event.sender)
    if (!entry) return
    const [owner] = entry
    const state = recordingControlStates.get(owner)?.mode || 'idle'
    if (action === 'hide') { hideRecordingOutline(owner); BrowserWindow.getAllWindows().find(win => win.webContents.id === owner)?.webContents.send('recording:control:action', action); return }
    if (!((action === 'start' && state === 'idle') || (action === 'pause' && state === 'recording') || (action === 'resume' && state === 'paused') || (action === 'stop' && (state === 'recording' || state === 'paused')))) return
    BrowserWindow.getAllWindows().find(win => win.webContents.id === owner)?.webContents.send('recording:control:action', action)
  })
  ipcMain.handle('recording:open-permission', () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'))
  ipcMain.handle('recording:microphone-access', () => process.platform !== 'darwin' ? true : systemPreferences.askForMediaAccess('microphone'))
  ipcMain.handle('recording:begin', async (event, sourceId) => {
    if (recordingOwner && recordingOwner !== event.sender.id) throw new Error('已有录屏正在进行')
    if (typeof sourceId !== 'string' || !/^(screen|window):\d+:\d+$/.test(sourceId)) throw new Error('请选择有效的屏幕或窗口')
    const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } })
    if (!sources.some(source => source.id === sourceId)) throw new Error('录制来源已失效，请刷新列表')
    const result = await recordingStore.begin(event.sender.id)
    recordingOwner = event.sender.id
    selectedCaptureSources.set(event.sender.id, sourceId)
    return result
  })
  ipcMain.handle('recording:append', (event, bytes) => recordingStore.append(event.sender.id, bytes))
  ipcMain.handle('recording:finish', async event => {
    selectedCaptureSources.delete(event.sender.id)
    hideRecordingOutline(event.sender.id)
    let result
    try { result = await recordingStore.finish(event.sender.id) }
    finally { if (recordingOwner === event.sender.id) recordingOwner = null }
    try { await normalizeWebm(ffmpegBinary(), result.path); result.bytes = (await fs.stat(result.path)).size }
    catch (error) { console.error('录屏 WebM 索引整理失败', error) }
    return result
  })
  ipcMain.handle('recording:abort', async event => { selectedCaptureSources.delete(event.sender.id); hideRecordingOutline(event.sender.id); if (recordingOwner === event.sender.id) recordingOwner = null; await recordingStore.abort(event.sender.id) })
  ipcMain.handle('recording:reveal', event => { const file = recordingStore.savedPath(event.sender.id); if (!file) throw new Error('没有已保存的录屏'); shell.showItemInFolder(file) })
  ipcMain.handle('recording:preview', event => {
    const file = recordingStore.savedPath(event.sender.id)
    if (!file) throw new Error('没有可预览的录屏')
    return recordingPreview.open(event.sender.id, file)
  })
  ipcMain.handle('recording:export-mp4', async (event, selection) => {
    const owner = event.sender.id
    const input = recordingStore.savedPath(owner)
    if (!input) throw new Error('没有可导出的录屏')
    if (recordingExports.has(owner)) throw new Error('正在导出视频')
    const range = trimRange(selection?.start, selection?.end, selection?.duration)
    if (selection.duration > 15 * 60 + 1) throw new Error('视频时长无效')
    const save = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      defaultPath: path.join(app.getPath('downloads'), path.basename(input, '.webm') + '.mp4'),
      filters: [{ name: 'MP4 视频', extensions: ['mp4'] }],
    })
    if (save.canceled || !save.filePath) return null
    if (path.resolve(save.filePath) === path.resolve(input)) throw new Error('导出路径不能覆盖原始录屏')
    const controller = new AbortController()
    recordingExports.set(owner, controller)
    try {
      const stat = await exportMp4(ffmpegBinary(), input, save.filePath, range, seconds => {
        if (!event.sender.isDestroyed()) event.sender.send('recording:export-progress', Math.min(99, Math.round(seconds / range.length * 100)))
      }, controller.signal)
      exportedRecordings.set(owner, save.filePath)
      return { name: path.basename(save.filePath), path: save.filePath, bytes: stat.size }
    } finally { recordingExports.delete(owner) }
  })
  ipcMain.handle('recording:export-cancel', event => { const controller = recordingExports.get(event.sender.id); controller?.abort(); return Boolean(controller) })
  ipcMain.handle('recording:reveal-export', event => { const file = exportedRecordings.get(event.sender.id); if (!file) throw new Error('没有已导出的 MP4'); shell.showItemInFolder(file) })
  ipcMain.handle('ip:local', () => localAddresses())
  ipcMain.handle('ip:lookup', (_event, ip) => lookupIp(ip))
  ipcMain.handle('http:replay', (_event, request) => replayRequest(request))
  ipcMain.handle('http:repeat', async (event, options) => {
    const sender = event.sender
    if (repeatControllers.has(sender.id)) throw new Error('已有重复测试正在进行')
    const controller = new AbortController()
    repeatControllers.set(sender.id, controller)
    try { return await repeatRequests(options, { signal: controller.signal, onProgress: progress => { if (!sender.isDestroyed()) sender.send('http:repeat:progress', progress) } }) }
    finally { repeatControllers.delete(sender.id) }
  })
  ipcMain.handle('http:repeat:cancel', event => { const controller = repeatControllers.get(event.sender.id); controller?.abort(); return Boolean(controller) })
  ipcMain.handle('http:variables:load', async () => {
    if (!safeStorage.isEncryptionAvailable()) return []
    try { return JSON.parse(safeStorage.decryptString(await fs.readFile(variablesFile()))) }
    catch (cause) { if (cause.code === 'ENOENT') return []; throw new Error('无法读取已保存的环境变量') }
  })
  ipcMain.handle('http:variables:save', async (_event, variables) => {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('此设备无法安全保存环境变量')
    if (!Array.isArray(variables) || variables.length > 30 || variables.some(item => !item || typeof item.name !== 'string' || typeof item.value !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(item.name) || item.value.length > 16_384)) throw new Error('环境变量无效')
    await fs.mkdir(app.getPath('userData'), { recursive: true })
    await fs.writeFile(variablesFile(), safeStorage.encryptString(JSON.stringify(variables)), { mode: 0o600 })
    return true
  })
  ipcMain.handle('transfer:state', () => transfer.state())
  ipcMain.handle('transfer:start', () => transfer.start())
  ipcMain.handle('transfer:stop', () => transfer.stop())
  ipcMain.handle('transfer:add', (_event, { bytes, name }) => transfer.addOutgoing(bytes, name))
  ipcMain.handle('transfer:read', (_event, id) => {
    const item = transfer.getIncoming(id)
    return item ? { bytes: item.bytes, type: item.type } : null
  })
  ipcMain.handle('transfer:reveal', (_event, id) => {
    const item = transfer.getIncoming(id)
    if (!item) throw new Error('图片不存在或会话已结束')
    shell.showItemInFolder(path.join(app.getPath('downloads'), item.name))
  })
  ipcMain.handle('transfer:copy-image', async (_event, id) => {
    const item = transfer.getIncoming(id)
    if (!item) throw new Error('图片不存在或会话已结束')
    const image = await decodeIncomingImage(item)
    clipboard.writeImage(image)
    const copied = clipboard.readImage()
    if (copied.isEmpty()) throw new Error('无法写入系统剪贴板')
    return copied.getSize()
  })
  ipcMain.handle('transfer:edit-source', async (_event, id) => {
    const item = transfer.getIncoming(id)
    if (!item) throw new Error('图片不存在或会话已结束')
    return (await decodeIncomingImage(item)).toPNG()
  })
  ipcMain.handle('transfer:copy-annotated', (_event, bytes) => {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 8 || bytes.byteLength > 80 * 1024 * 1024) throw new Error('标注图片数据无效或过大')
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    if (!Buffer.from(bytes.subarray(0, 8)).equals(signature)) throw new Error('标注图片必须为 PNG')
    const image = nativeImage.createFromBuffer(Buffer.from(bytes))
    if (image.isEmpty()) throw new Error('无法读取标注图片')
    clipboard.writeImage(image)
    const copied = clipboard.readImage()
    if (copied.isEmpty()) throw new Error('无法写入系统剪贴板')
    return copied.getSize()
  })
  createWindow()
  app.on('activate', () => { if (!mainWindow || mainWindow.isDestroyed()) createWindow(); else { mainWindow.show(); mainWindow.focus() } })
})

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
