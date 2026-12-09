export type Header = { name: string; value: string }
export type ReplayRequest = { method: string; url: string; headers: Header[]; body: string }
export type ReplayResponse = { status: number; statusText: string; headers: Header[]; body: string; durationMs: number; truncated: boolean }
export type HarEntry = { id: number; method: string; url: string; host: string; status: number; statusText: string; durationMs: number; size: number; started: string; requestHeaders: Header[]; responseHeaders: Header[]; requestBody: string; responseBody: string; mimeType: string }
export type Assertion = { id: string; kind: 'status' | 'duration' | 'exists' | 'equals'; path: string; expected: string }
export type AssertionResult = { id: string; passed: boolean; message: string }

const asHeaders = (value: unknown): Header[] => Array.isArray(value) ? value.filter(item => item && typeof item.name === 'string' && typeof item.value === 'string').map(item => ({ name: item.name, value: item.value })) : []
const asString = (value: unknown) => typeof value === 'string' ? value : ''
const asNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : 0

export function parseHar(source: string): HarEntry[] {
  if (source.length > 30_000_000) throw new Error('HAR 文件不能超过 30 MB')
  let parsed: any
  try { parsed = JSON.parse(source) } catch { throw new Error('HAR 不是有效的 JSON') }
  if (!Array.isArray(parsed?.log?.entries)) throw new Error('缺少 log.entries，无法识别 HAR 文件')
  if (parsed.log.entries.length > 10_000) throw new Error('HAR 请求超过 10,000 条，请先缩小导出范围')
  return parsed.log.entries.map((entry: any, id: number) => {
    const url = asString(entry?.request?.url)
    let host = ''
    try { host = new URL(url).host } catch { /* Keep malformed URLs visible in the list. */ }
    const content = entry?.response?.content
    const mimeType = asString(content?.mimeType)
    let responseBody = asString(content?.text)
    if (content?.encoding === 'base64' && responseBody && /json|xml|text|javascript|html|x-www-form-urlencoded/i.test(mimeType)) {
      try { responseBody = new TextDecoder().decode(Uint8Array.from(atob(responseBody), char => char.charCodeAt(0))) }
      catch { responseBody = '[无法解码 Base64 响应]' }
    } else if (content?.encoding === 'base64') responseBody = '[二进制响应]'
    return {
      id, method: asString(entry?.request?.method).toUpperCase() || 'GET', url, host,
      status: asNumber(entry?.response?.status), statusText: asString(entry?.response?.statusText),
      durationMs: asNumber(entry?.time), size: asNumber(content?.size), started: asString(entry?.startedDateTime),
      requestHeaders: asHeaders(entry?.request?.headers), responseHeaders: asHeaders(entry?.response?.headers),
      requestBody: asString(entry?.request?.postData?.text), responseBody: responseBody.slice(0, 1_000_000), mimeType,
    }
  })
}

export function harToReplay(entry: HarEntry): ReplayRequest {
  const url = new URL(entry.url)
  const headers = entry.requestHeaders.filter(header => !/^(host|content-length|connection|cookie|authorization|proxy-authorization|sec-|:)/i.test(header.name))
  return { method: entry.method, url: url.toString(), headers, body: entry.requestBody }
}

export async function curlToReplay(source: string): Promise<ReplayRequest> {
  const input = source.trim().replace(/^\$\s+/, '')
  if (!/^curl(?:\s|$)/.test(input)) throw new Error('请粘贴以 curl 开头的命令')
  const { toHarStringWarn } = await import('curlconverter')
  const [json, warnings] = toHarStringWarn(input)
  const parsed = JSON.parse(json)
  const requests = parsed?.log?.entries
  if (!Array.isArray(requests) || requests.length !== 1) throw new Error('一次只能重放一条 cURL 请求')
  const request = requests[0].request
  const url = new URL(request.url)
  for (const item of request.queryString || []) url.searchParams.append(item.name, item.value)
  const headers = asHeaders(request.headers).filter(header => !/^(host|content-length|connection|sec-|:)/i.test(header.name))
  const unsupported = warnings.map(([, message]) => message).filter(message => !/^--compressed\b/.test(message))
  if (unsupported.length) throw new Error(`cURL 包含暂不支持的选项：${unsupported.join('；')}`)
  return { method: request.method, url: url.toString(), headers, body: asString(request.postData?.text) }
}

export function prettyBody(body: string, mimeType = ''): string {
  if (!body) return ''
  if (/json/i.test(mimeType) || /^[\s]*[\[{]/.test(body)) {
    try { return JSON.stringify(JSON.parse(body), null, 2) } catch { /* Show malformed JSON unchanged. */ }
  }
  return body
}

export function readJsonPath(value: unknown, path: string): { found: boolean; value: unknown } {
  if (!path.startsWith('$')) throw new Error('JSONPath 必须以 $ 开头')
  let current = value
  let position = 1
  while (position < path.length) {
    let key: string | number
    if (path[position] === '.') {
      const match = /^[A-Za-z_$][\w$]*/.exec(path.slice(position + 1))
      if (!match) throw new Error('JSONPath 语法错误')
      key = match[0]; position += match[0].length + 1
    } else if (path[position] === '[') {
      const match = /^\[(\d+|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')\]/.exec(path.slice(position))
      if (!match) throw new Error('JSONPath 语法错误')
      const part = match[1]
      key = /^\d+$/.test(part) ? Number(part) : part[0] === '"' ? JSON.parse(part) : part.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, '\\')
      position += match[0].length
    } else throw new Error('JSONPath 语法错误')
    if (current === null || typeof current !== 'object' || !Object.prototype.hasOwnProperty.call(current, key)) return { found: false, value: undefined }
    current = (current as Record<string | number, unknown>)[key]
  }
  return { found: true, value: current }
}

export function evaluateAssertions(response: ReplayResponse, assertions: Assertion[]): AssertionResult[] {
  let json: unknown
  let jsonError = false
  try { json = JSON.parse(response.body) } catch { jsonError = true }
  return assertions.map(assertion => {
    if (assertion.kind === 'status') {
      const passed = String(response.status) === assertion.expected.trim()
      return { id: assertion.id, passed, message: `状态码 ${response.status}${passed ? ' = ' : ' ≠ '}${assertion.expected.trim()}` }
    }
    if (assertion.kind === 'duration') {
      const limit = Number(assertion.expected)
      const passed = Number.isFinite(limit) && limit >= 0 && response.durationMs <= limit
      return { id: assertion.id, passed, message: `${Math.round(response.durationMs)} ms ${passed ? '≤' : '>'} ${assertion.expected} ms` }
    }
    if (jsonError) return { id: assertion.id, passed: false, message: '响应不是有效的 JSON' }
    try {
      const result = readJsonPath(json, assertion.path.trim())
      if (assertion.kind === 'exists') return { id: assertion.id, passed: result.found, message: `${assertion.path} ${result.found ? '存在' : '不存在'}` }
      const actual = typeof result.value === 'string' ? result.value : JSON.stringify(result.value)
      const passed = result.found && actual === assertion.expected
      return { id: assertion.id, passed, message: `${assertion.path} = ${result.found ? actual : '未找到'}${passed ? '' : `，期望 ${assertion.expected}`}` }
    } catch (cause) { return { id: assertion.id, passed: false, message: cause instanceof Error ? cause.message : '断言失败' } }
  })
}
