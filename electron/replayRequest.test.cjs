const { test, expect } = require('bun:test')
const http = require('node:http')
const { replayRequest, validateReplayRequest } = require('./replayRequest.cjs')

test('replays a request to a local test server and reads JSON response', async () => {
  const server = http.createServer(async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ method: req.method, token: req.headers['x-test-token'], body: Buffer.concat(chunks).toString() }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    const response = await replayRequest({ method: 'POST', url: `http://127.0.0.1:${server.address().port}/test`, headers: [{ name: 'x-test-token', value: 'abc' }, { name: '', value: '' }], body: '{"x":1}' })
    expect(response.status).toBe(200)
    expect(JSON.parse(response.body)).toEqual({ method: 'POST', token: 'abc', body: '{"x":1}' })
    expect(response.durationMs).toBeGreaterThanOrEqual(0)
  } finally { server.close() }
})

test('rejects non-web URLs and bodies on GET', () => {
  expect(() => validateReplayRequest({ method: 'GET', url: 'file:///etc/passwd', headers: [], body: '' })).toThrow('HTTP 和 HTTPS')
  expect(() => validateReplayRequest({ method: 'GET', url: 'https://example.com', headers: [], body: 'x' })).toThrow('不能携带请求体')
})
