const MAX_BODY_BYTES = 5 * 1024 * 1024
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024
const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])

function validateReplayRequest(input) {
  if (!input || typeof input !== 'object') throw new Error('请求内容无效')
  const method = String(input.method || 'GET').toUpperCase()
  if (!METHODS.has(method)) throw new Error('不支持此请求方法')
  if (typeof input.url !== 'string' || input.url.length > 8192) throw new Error('请求地址无效')
  let url
  try { url = new URL(input.url) } catch { throw new Error('请求地址无效') }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('仅支持 HTTP 和 HTTPS 请求')
  if (url.username || url.password) throw new Error('请将认证信息放在请求头中')
  const body = String(input.body || '')
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) throw new Error('请求体不能超过 5 MB')
  if ((method === 'GET' || method === 'HEAD') && body) throw new Error(`${method} 请求不能携带请求体`)
  if (!Array.isArray(input.headers) || input.headers.length > 100) throw new Error('请求头不能超过 100 项')
  const headers = new Headers()
  for (const item of input.headers) {
    if (!item || typeof item.name !== 'string' || typeof item.value !== 'string' || item.name.length > 256 || item.value.length > 16_384) throw new Error('请求头无效')
    if (!item.name.trim()) continue
    if (/^(host|content-length|connection|transfer-encoding|proxy-|sec-|:)/i.test(item.name)) continue
    headers.append(item.name, item.value)
  }
  return { method, url: url.toString(), headers, body }
}

async function replayRequest(input, fetcher = fetch, externalSignal) {
  const request = validateReplayRequest(input)
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (externalSignal?.aborted) controller.abort()
  else externalSignal?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(() => controller.abort(), 30_000)
  const started = performance.now()
  try {
    const response = await fetcher(request.url, {
      method: request.method,
      headers: request.headers,
      body: request.body || undefined,
      redirect: 'manual',
      signal: controller.signal,
    })
    const contentType = response.headers.get('content-type') || ''
    const isText = /^(text\/|application\/(json|xml|javascript|x-www-form-urlencoded|graphql|problem\+json))|\+(json|xml)/i.test(contentType)
    let body = ''
    let truncated = false
    if (isText && response.body) {
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let size = 0
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > MAX_RESPONSE_BYTES) { truncated = true; await reader.cancel(); break }
        body += decoder.decode(value, { stream: true })
      }
      body += decoder.decode()
    } else if (response.body && !isText) body = '[二进制响应未显示]'
    return {
      status: response.status,
      statusText: response.statusText,
      headers: [...response.headers].map(([name, value]) => ({ name, value })),
      body,
      durationMs: performance.now() - started,
      truncated,
    }
  } catch (cause) {
    if (externalSignal?.aborted) throw new Error('重复测试已取消')
    if (controller.signal.aborted) throw new Error('请求超过 30 秒，已取消')
    throw new Error(cause instanceof Error ? `请求失败：${cause.message}` : '请求失败')
  } finally { clearTimeout(timer); externalSignal?.removeEventListener('abort', abort) }
}

module.exports = { replayRequest, validateReplayRequest }
