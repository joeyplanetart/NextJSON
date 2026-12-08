const { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, shell } = require('electron')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { createTransferSession } = require('./transferServer.cjs')
const { saveUniqueImage } = require('./transferFiles.cjs')
const { jpegOrientation, stripPngExif, transforms } = require('./imageOrientation.cjs')

const isDev = !app.isPackaged
const execFileAsync = promisify(execFile)
const transfer = createTransferSession(state => {
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send('transfer:update', state)
}, async (bytes, name) => {
  try { return await saveUniqueImage(app.getPath('downloads'), bytes, name) }
  catch (cause) {
    const error = new Error(`无法保存到下载文件夹：${cause.message}`)
    error.saveFailed = true
    throw error
  }
})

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
    },
  })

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
  win.on('closed', () => { void transfer.stop() })
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'NextJSON', submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'quit' }] },
    { label: '编辑', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: '视图', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }] },
  ]))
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
    const orientation = item.type === 'image/jpeg' ? jpegOrientation(item.bytes) : 1
    let image = orientation === 1 ? nativeImage.createFromBuffer(item.bytes) : nativeImage.createEmpty()
    if (image.isEmpty()) {
      const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nextjson-copy-'))
      try {
        const source = path.join(tempDir, item.name)
        const output = path.join(tempDir, 'clipboard.png')
        await fs.writeFile(source, item.bytes)
        await execFileAsync('/usr/bin/sips', [...(transforms[orientation] || []), '-s', 'format', 'png', source, '--out', output], { timeout: 15_000 })
        image = nativeImage.createFromBuffer(stripPngExif(await fs.readFile(output)))
      } catch { throw new Error('无法按照片方向复制图片，请尝试先转换为 PNG') }
      finally { await fs.rm(tempDir, { recursive: true, force: true }) }
    }
    if (image.isEmpty()) throw new Error('此图片格式无法复制，请先转换为 PNG 或 JPG')
    clipboard.writeImage(image)
    const copied = clipboard.readImage()
    if (copied.isEmpty()) throw new Error('无法写入系统剪贴板')
    return copied.getSize()
  })
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
