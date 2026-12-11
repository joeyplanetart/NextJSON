const http = require('node:http')
const fs = require('node:fs')
const { randomBytes } = require('node:crypto')

function parseRange(header, size) {
  if (!header) return { start: 0, end: size - 1, partial: false }
  const suffix = /^bytes=-(\d+)$/.exec(header)
  if (suffix) {
    const length = Number(suffix[1])
    return Number.isSafeInteger(length) && length > 0 ? { start: Math.max(0, size - length), end: size - 1, partial: true } : null
  }
  const match = /^bytes=(\d+)-(\d*)$/.exec(header)
  if (!match) return null
  const start = Number(match[1])
  const end = match[2] ? Number(match[2]) : size - 1
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || end < start) return null
  return { start, end: Math.min(end, size - 1), partial: true }
}

function createRecordingPreview() {
  const files = new Map()
  const ownerTokens = new Map()
  let server = null

  async function open(owner, filePath) {
    if (!server) {
      server = http.createServer(async (request, response) => {
        if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405).end(); return }
        const file = files.get(request.url?.slice(1))
        if (!file) { response.writeHead(404).end(); return }
        try {
          const { size } = await fs.promises.stat(file)
          const range = parseRange(request.headers.range, size)
          if (!range) { response.writeHead(416, { 'Content-Range': `bytes */${size}` }).end(); return }
          response.writeHead(range.partial ? 206 : 200, {
            'Content-Type': 'video/webm', 'Accept-Ranges': 'bytes',
            'Content-Length': range.end - range.start + 1,
            ...(range.partial ? { 'Content-Range': `bytes ${range.start}-${range.end}/${size}` } : {}),
            'Cache-Control': 'no-store',
          })
          if (request.method === 'HEAD') { response.end(); return }
          fs.createReadStream(file, { start: range.start, end: range.end }).on('error', () => response.destroy()).pipe(response)
        } catch { response.writeHead(404).end() }
      })
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
    }
    closeOwner(owner)
    const token = randomBytes(24).toString('hex')
    files.set(token, filePath)
    ownerTokens.set(owner, token)
    return `http://127.0.0.1:${server.address().port}/${token}`
  }

  function closeOwner(owner) {
    const token = ownerTokens.get(owner)
    if (token) files.delete(token)
    ownerTokens.delete(owner)
  }

  function close() { server?.close(); server = null; files.clear(); ownerTokens.clear() }
  return { open, closeOwner, close }
}

module.exports = { createRecordingPreview, parseRange }
