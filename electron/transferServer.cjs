const http = require('node:http')
const os = require('node:os')
const { randomBytes, randomUUID } = require('node:crypto')
const path = require('node:path')
const { mobilePage } = require('./transferMobilePage.cjs')

const MAX_FILE_BYTES = 20 * 1024 * 1024
const MAX_TOTAL_BYTES = 100 * 1024 * 1024
const MAX_FILES = 20
const IDLE_TIMEOUT_MS = 60 * 60 * 1000

function networkAddresses() {
  return [...new Set(Object.values(os.networkInterfaces()).flat().filter(item => item && item.family === 'IPv4' && !item.internal && isLocalAddress(item.address)).map(item => item.address))]
}

function isLocalAddress(address) {
  const parts = address.split('.').map(Number)
  return parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168) || (parts[0] === 169 && parts[1] === 254) || (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127)
}

function imageType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png'
  if (bytes.length >= 3 && bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return 'image/jpeg'
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  if (bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) return 'image/gif'
  if (bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp' && ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(bytes.toString('ascii', 8, 12))) return 'image/heic'
  return null
}

function safeName(name, type) {
  const extension = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif', 'image/heic': '.heic' }[type]
  const clean = path.basename(String(name || 'image').replace(/[\\/]/g, '_')).replace(/[\x00-\x1f\x7f]/g, '').slice(0, 120) || 'image'
  return clean.toLowerCase().endsWith(extension) || (type === 'image/heic' && clean.toLowerCase().endsWith('.heif')) ? clean : `${clean}${extension}`
}

function createTransferSession(onChange = () => {}, saveIncoming = async (_bytes, name) => name) {
  let server = null
  let token = ''
  let port = 0
  let files = []
  let expiryTimer = null

  function scheduleExpiry() {
    if (expiryTimer) clearTimeout(expiryTimer)
    expiryTimer = setTimeout(() => { void api.stop() }, IDLE_TIMEOUT_MS)
    expiryTimer.unref?.()
  }

  function state() {
    return { active: !!server, port, token, addresses: networkAddresses(), files: files.map(({ bytes, ...metadata }) => metadata) }
  }

  function store(bytes, name, direction) {
    if (!server) throw new Error('传输会话已结束')
    const data = Buffer.from(bytes)
    if (!data.length || data.length > MAX_FILE_BYTES) throw new Error('图片大小须在 20 MB 以内')
    const type = imageType(data)
    if (!type) throw new Error('仅支持 PNG、JPG、WebP、GIF、HEIC 图片')
    while (files.length >= MAX_FILES || files.reduce((sum, item) => sum + item.size, 0) + data.length > MAX_TOTAL_BYTES) files.shift()
    const item = { id: randomUUID(), name: safeName(name, type), type, size: data.length, direction, createdAt: Date.now(), bytes: data }
    files.push(item)
    scheduleExpiry()
    onChange(state())
    return item.id
  }

  function response(res, status, body, type = 'text/plain; charset=utf-8') {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' })
    res.end(body)
  }

  async function handle(req, res) {
    const url = new URL(req.url || '/', 'http://localhost')
    const authorized = req.headers['x-transfer-token'] === token || url.searchParams.get('token') === token
    if (req.method === 'GET' && url.pathname === `/t/${token}`) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; img-src 'self' blob: data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self';", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' })
      res.end(mobilePage)
      return
    }
    if (!authorized) { response(res, 404, 'Not found'); return }
    if (req.method === 'GET' && url.pathname === '/api/state') { response(res, 200, JSON.stringify(state().files), 'application/json; charset=utf-8'); return }
    if (req.method === 'GET' && url.pathname.startsWith('/api/preview/')) {
      const item = files.find(file => file.id === url.pathname.slice('/api/preview/'.length))
      if (!item || item.direction !== 'outgoing') { response(res, 404, 'Not found'); return }
      res.writeHead(200, { 'Content-Type': item.type, 'Content-Length': item.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      res.end(item.bytes)
      return
    }
    if (req.method === 'GET' && url.pathname.startsWith('/api/file/')) {
      const item = files.find(file => file.id === url.pathname.slice('/api/file/'.length))
      if (!item || item.direction !== 'outgoing') { response(res, 404, 'Not found'); return }
      res.writeHead(200, { 'Content-Type': item.type, 'Content-Length': item.size, 'Content-Disposition': `attachment; filename="image"; filename*=UTF-8''${encodeURIComponent(item.name)}`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      res.end(item.bytes)
      return
    }
    if (req.method === 'POST' && url.pathname === '/api/upload') {
      const declared = Number(req.headers['content-length'])
      if (Number.isFinite(declared) && declared > MAX_FILE_BYTES) { response(res, 413, '图片不能超过 20 MB'); return }
      const chunks = []
      let size = 0
      try {
        for await (const chunk of req) {
          size += chunk.length
          if (size > MAX_FILE_BYTES) throw new Error('图片不能超过 20 MB')
          chunks.push(chunk)
        }
        const data = Buffer.concat(chunks)
        const type = imageType(data)
        if (!type) throw new Error('仅支持 PNG、JPG、WebP、GIF、HEIC 图片')
        const savedName = await saveIncoming(data, safeName(url.searchParams.get('name'), type))
        const id = store(data, savedName, 'incoming')
        response(res, 201, JSON.stringify({ id, name: savedName }), 'application/json; charset=utf-8')
      } catch (error) { if (!res.headersSent) response(res, error.saveFailed ? 500 : 400, error.message) }
      return
    }
    response(res, 404, 'Not found')
  }

  const api = {
    state,
    async start() {
      if (server) return state()
      token = randomBytes(24).toString('hex')
      files = []
      const instance = http.createServer((req, res) => { void handle(req, res) })
      try {
        await new Promise((resolve, reject) => { instance.once('error', reject); instance.listen(0, '0.0.0.0', resolve) })
        server = instance
        port = instance.address().port
        scheduleExpiry()
        onChange(state())
        return state()
      } catch (error) { instance.close(); token = ''; throw error }
    },
    async stop() {
      const instance = server
      server = null
      token = ''
      port = 0
      files = []
      if (expiryTimer) clearTimeout(expiryTimer)
      expiryTimer = null
      onChange(state())
      if (instance) await new Promise(resolve => { instance.close(resolve); instance.closeAllConnections() })
      return state()
    },
    addOutgoing(bytes, name) {
      if (!server) throw new Error('请先开启传输会话')
      return store(bytes, name, 'outgoing')
    },
    getIncoming(id) { return files.find(file => file.id === id && file.direction === 'incoming') || null },
    getFile(id) { return files.find(file => file.id === id) || null },
  }
  return api
}

module.exports = { createTransferSession, MAX_FILE_BYTES, imageType, networkAddresses }
