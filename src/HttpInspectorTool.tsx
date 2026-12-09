import { useEffect, useMemo, useRef, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { json } from '@codemirror/lang-json'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { Check, CircleAlert, ClipboardCopy, FileInput, FolderOpen, Maximize2, Minimize2, Play, Plus, RotateCcw, Save, Search, ShieldCheck, Trash2, UploadCloud } from 'lucide-react'
import { curlToReplay, evaluateAssertions, harToReplay, parseHar, prettyBody, type Assertion, type HarEntry, type Header, type ReplayRequest, type ReplayResponse } from './httpTools'
import RepeatRequestTool from './RepeatRequestTool'
import './httpInspector.css'

type Variable = { name: string; value: string }
const emptyRequest: ReplayRequest = { method: 'GET', url: '', headers: [], body: '' }
const sensitiveHeader = /^(authorization|cookie|set-cookie|proxy-authorization|x-api-key|api-key)$/i
const jsonTheme = EditorView.theme({
  '&': { height: '100%', background: 'transparent', color: '#dce5f2', fontSize: '12px' },
  '.cm-scroller': { fontFamily: '"SFMono-Regular", Consolas, monospace', lineHeight: '20px' },
  '.cm-content': { padding: '14px' },
  '.cm-gutters': { background: '#1b2430', color: '#6f7f96', border: 'none' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: '#5268a655 !important' },
}, { dark: true })
const jsonHighlight = HighlightStyle.define([
  { tag: tags.propertyName, color: '#9db9ee' },
  { tag: tags.string, color: '#a9d9bb' },
  { tag: tags.number, color: '#f0bd85' },
  { tag: [tags.bool, tags.null], color: '#d3b8ee' },
  { tag: [tags.brace, tags.squareBracket, tags.separator], color: '#c6d0e0' },
])
const codeExtensions = [json(), syntaxHighlighting(jsonHighlight), EditorView.lineWrapping, jsonTheme]
const codeSetup = { lineNumbers: true, foldGutter: false, highlightActiveLine: false, syntaxHighlighting: false }

function formatHeaders(headers: Header[], reveal: boolean) {
  return headers.map(item => `${item.name}: ${!reveal && sensitiveHeader.test(item.name) ? '••••••' : item.value}`).join('\n') || '无'
}

function statusClass(status: number) { return status === 0 ? 'muted' : status >= 500 ? 'error' : status >= 400 ? 'warn' : status >= 300 ? 'redirect' : 'success' }

function applyVariables(request: ReplayRequest, variables: Variable[]): ReplayRequest {
  const values = new Map(variables.filter(item => item.name).map(item => [item.name, item.value]))
  const replace = (text: string) => text.replace(/\{\{\s*([A-Za-z_][\w]*)\s*\}\}/g, (_, name: string) => {
    if (!values.has(name)) throw new Error(`缺少环境变量：${name}`)
    return values.get(name) || ''
  })
  return { method: request.method, url: replace(request.url), headers: request.headers.map(item => ({ name: item.name, value: replace(item.value) })), body: replace(request.body) }
}

export default function HttpInspectorTool({ curlSeed }: { curlSeed?: { text: string; id: number } | null }) {
  const [tab, setTab] = useState<'har' | 'replay' | 'repeat'>('har')
  const [harName, setHarName] = useState('')
  const [entries, setEntries] = useState<HarEntry[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [filter, setFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [detailTab, setDetailTab] = useState<'request' | 'response' | 'headers'>('response')
  const [revealSensitive, setRevealSensitive] = useState(false)
  const [request, setRequest] = useState<ReplayRequest>(emptyRequest)
  const [curl, setCurl] = useState('')
  const [variables, setVariables] = useState<Variable[]>([])
  const [response, setResponse] = useState<ReplayResponse | null>(null)
  const [responseTab, setResponseTab] = useState<'body' | 'headers'>('body')
  const [responseExpanded, setResponseExpanded] = useState(false)
  const [assertions, setAssertions] = useState<Assertion[]>([{ id: crypto.randomUUID(), kind: 'status', path: '', expected: '200' }])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [toast, setToast] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => { if (window.nextjson) void window.nextjson.loadHttpVariables().then(setVariables).catch(() => setNotice('已保存的环境变量无法读取')) }, [])
  useEffect(() => { if (curlSeed) { setCurl(curlSeed.text); setTab('replay') } }, [curlSeed])

  const filtered = useMemo(() => entries.filter(entry => {
    const needle = filter.toLowerCase()
    if (needle && !`${entry.method} ${entry.url} ${entry.status}`.toLowerCase().includes(needle)) return false
    if (statusFilter === 'errors') return entry.status >= 400 || entry.status === 0
    if (statusFilter === 'slow') return entry.durationMs >= 1000
    if (statusFilter === '2xx') return entry.status >= 200 && entry.status < 300
    return true
  }), [entries, filter, statusFilter])
  const selected = filtered.find(entry => entry.id === selectedId) || filtered[0]
  const stats = useMemo(() => ({ total: entries.length, errors: entries.filter(entry => entry.status >= 400 || entry.status === 0).length, slow: entries.filter(entry => entry.durationMs >= 1000).length, domains: new Set(entries.map(entry => entry.host).filter(Boolean)).size }), [entries])
  const results = useMemo(() => response ? evaluateAssertions(response, assertions) : [], [response, assertions])
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(current => current === message ? '' : current), 2500) }

  const importFile = async (file: File) => {
    setError(''); setNotice('')
    try {
      if (file.size > 30_000_000) throw new Error('HAR 文件不能超过 30 MB')
      const parsed = parseHar(await file.text())
      setEntries(parsed); setHarName(file.name); setSelectedId(parsed[0]?.id ?? null); setFilter(''); setStatusFilter('all')
      notify(`已导入 ${parsed.length} 条请求`)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'HAR 导入失败') }
  }
  const selectForReplay = (entry: HarEntry) => {
    try { setRequest(harToReplay(entry)); setCurl(''); setResponse(null); setTab('replay'); setError(''); setNotice('为安全起见，HAR 中的 Cookie 和认证头没有自动带入；需要时请手动添加。') }
    catch { setError('此请求的 URL 无效，无法重放') }
  }
  const parseCurl = async () => {
    setBusy(true); setError(''); setNotice('')
    try { setRequest(await curlToReplay(curl)); setResponse(null); notify('已解析 cURL，可检查后发送') }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'cURL 解析失败') }
    finally { setBusy(false) }
  }
  const runReplay = async () => {
    if (!window.nextjson) { setError('请在 NextJSON Mac 应用中发送请求'); return }
    setBusy(true); setError(''); setResponse(null)
    try { setResponse(await window.nextjson.replayRequest(applyVariables(request, variables))) }
    catch (cause) { setError(cause instanceof Error ? cause.message : '请求失败') }
    finally { setBusy(false) }
  }
  const saveVariables = async () => {
    try { if (!window.nextjson) throw new Error('请在 Mac 应用中保存环境变量'); await window.nextjson.saveHttpVariables(variables.filter(item => item.name)); notify('环境变量已加密保存到本机') }
    catch (cause) { setError(cause instanceof Error ? cause.message : '保存失败') }
  }
  const copyText = async (text: string) => {
    try { if (window.nextjson) window.nextjson.copy(text); else await navigator.clipboard.writeText(text); notify('已复制') }
    catch { setError('复制失败') }
  }
  const updateHeader = (index: number, field: keyof Header, value: string) => setRequest(current => ({ ...current, headers: current.headers.map((item, at) => at === index ? { ...item, [field]: value } : item) }))
  const updateAssertion = (id: string, values: Partial<Assertion>) => setAssertions(current => current.map(item => item.id === id ? { ...item, ...values } : item))

  return <main className="http-tool">
    <div className="http-title"><div><span className="eyebrow">QA NETWORK TOOLS</span><h1>HAR 分析与接口测试</h1><p>分析浏览器请求、重放接口并检查响应。HAR 与请求内容只在本机处理。</p></div><div className="http-tabs"><button className={tab === 'har' ? 'active' : ''} onClick={() => setTab('har')}>HAR 分析</button><button className={tab === 'replay' ? 'active' : ''} onClick={() => setTab('replay')}>接口重放</button><button className={tab === 'repeat' ? 'active' : ''} onClick={() => setTab('repeat')}>重复测试</button></div></div>
    {tab === 'har' ? <>
      <div className="http-toolbar"><input ref={fileInput} type="file" accept=".har,.json,application/json" hidden onChange={event => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = '' }} /><button className="http-primary" onClick={() => fileInput.current?.click()}><FolderOpen size={15} />导入 HAR</button><span className="http-file-name">{harName || '支持拖入 Chrome DevTools 导出的 .har 文件'}</span>{entries.length > 0 && <button className="http-ghost" onClick={() => { setEntries([]); setHarName(''); setSelectedId(null) }}><Trash2 size={14} />清空</button>}</div>
      {entries.length ? <><div className="http-stats"><span>请求 <strong>{stats.total}</strong></span><span>失败 <strong className="bad">{stats.errors}</strong></span><span>慢请求 ≥1s <strong>{stats.slow}</strong></span><span>域名 <strong>{stats.domains}</strong></span></div><div className="http-filters"><label><Search size={14} /><input value={filter} onChange={event => setFilter(event.target.value)} placeholder="搜索 URL、方法或状态码" /></label><select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="all">全部请求</option><option value="errors">失败请求</option><option value="slow">慢请求 ≥1s</option><option value="2xx">成功请求 2xx</option></select><span>{filtered.length} 条结果</span></div><div className="http-har-layout"><section className="http-panel http-request-list">{filtered.length ? filtered.map(entry => <button key={entry.id} className={`http-request-row ${selected?.id === entry.id ? 'selected' : ''}`} onClick={() => setSelectedId(entry.id)}><span className={`http-status ${statusClass(entry.status)}`}>{entry.status || 'ERR'}</span><span className="http-request-text"><strong>{entry.method} {(() => { try { const url = new URL(entry.url); return url.pathname + url.search } catch { return entry.url } })()}</strong><small>{entry.host || '未知域名'}</small></span><span className="http-duration">{Math.round(entry.durationMs)} ms</span></button>) : <div className="http-empty">没有匹配的请求</div>}</section><section className="http-panel http-details">{selected ? <><div className="http-detail-heading"><div><strong>{selected.method} <span className={statusClass(selected.status)}>{selected.status || 'ERR'}</span></strong><p title={selected.url}>{selected.url}</p><small>{selected.started ? new Date(selected.started).toLocaleString('zh-CN') : '无时间'} · {Math.round(selected.durationMs)} ms · {selected.size > 0 ? `${Math.round(selected.size / 1024)} KB` : '未知大小'}</small></div><button className="http-primary" onClick={() => selectForReplay(selected)}><Play size={14} />重放此请求</button></div><div className="http-detail-tabs"><button className={detailTab === 'response' ? 'active' : ''} onClick={() => setDetailTab('response')}>响应体</button><button className={detailTab === 'request' ? 'active' : ''} onClick={() => setDetailTab('request')}>请求体</button><button className={detailTab === 'headers' ? 'active' : ''} onClick={() => setDetailTab('headers')}>请求头 / 响应头</button></div>{detailTab === 'headers' ? <div className="http-detail-scroll"><button className="http-ghost" onClick={() => setRevealSensitive(value => !value)}><ShieldCheck size={13} />{revealSensitive ? '隐藏敏感值' : '显示敏感值'}</button><h3>请求头</h3><pre>{formatHeaders(selected.requestHeaders, revealSensitive)}</pre><h3>响应头</h3><pre>{formatHeaders(selected.responseHeaders, revealSensitive)}</pre></div> : <div className="http-code">{(detailTab === 'response' ? selected.responseBody : selected.requestBody) ? <CodeMirror value={prettyBody(detailTab === 'response' ? selected.responseBody : selected.requestBody, detailTab === 'response' ? selected.mimeType : '')} extensions={codeExtensions} readOnly theme="none" basicSetup={codeSetup} /> : <div className="http-empty">HAR 中没有记录{detailTab === 'response' ? '响应' : '请求'}内容</div>}</div>}</> : <div className="http-empty">选择一条请求查看详情</div>}</section></div></> : <div className="http-import-empty" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) void importFile(file) }}><UploadCloud size={40} /><strong>拖入 HAR 文件，或点击“导入 HAR”</strong><span>最多 30 MB、10,000 条请求；认证信息默认隐藏，重放时不会自动带入</span></div>}
    </> : tab === 'replay' ? <div className="http-replay-layout"><section className="http-panel http-request-editor"><div className="http-panel-heading"><strong><FileInput size={16} />请求</strong><button className="http-ghost" onClick={() => { setRequest(emptyRequest); setCurl(''); setResponse(null); setError('') }}><RotateCcw size={13} />重置</button></div><div className="http-editor-scroll"><label className="http-field"><span>粘贴浏览器复制的 cURL</span><textarea rows={3} value={curl} onChange={event => setCurl(event.target.value)} placeholder="curl 'https://api.example.com/items' -H 'accept: application/json'" spellCheck={false} /></label><button className="http-secondary" disabled={!curl.trim() || busy} onClick={() => void parseCurl()}>解析 cURL</button><div className="http-method-url"><select aria-label="请求方法" value={request.method} onChange={event => setRequest(current => ({ ...current, method: event.target.value }))}>{['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map(method => <option key={method}>{method}</option>)}</select><input aria-label="请求 URL" value={request.url} onChange={event => setRequest(current => ({ ...current, url: event.target.value }))} placeholder="https://api.example.com/items/{{id}}" /></div><div className="http-section-heading"><strong>请求头</strong><button onClick={() => setRequest(current => ({ ...current, headers: [...current.headers, { name: '', value: '' }] }))}><Plus size={13} />添加</button></div>{request.headers.map((header, index) => <div className="http-header-row" key={index}><input aria-label={`请求头 ${index + 1} 名称`} value={header.name} onChange={event => updateHeader(index, 'name', event.target.value)} placeholder="Header" /><input aria-label={`请求头 ${index + 1} 值`} value={header.value} onChange={event => updateHeader(index, 'value', event.target.value)} placeholder="Value" /><button aria-label="删除请求头" onClick={() => setRequest(current => ({ ...current, headers: current.headers.filter((_, at) => at !== index) }))}><Trash2 size={13} /></button></div>)}<label className="http-field"><span>请求体</span><textarea rows={5} value={request.body} onChange={event => setRequest(current => ({ ...current, body: event.target.value }))} placeholder="JSON、XML 或文本；GET/HEAD 不支持请求体" spellCheck={false} /></label><div className="http-section-heading"><strong>环境变量 <small>使用 {'{{name}}'} 引用</small></strong><button onClick={() => setVariables(current => [...current, { name: '', value: '' }])}><Plus size={13} />添加</button></div>{variables.map((variable, index) => <div className="http-header-row" key={index}><input aria-label={`变量 ${index + 1} 名称`} value={variable.name} onChange={event => setVariables(current => current.map((item, at) => at === index ? { ...item, name: event.target.value } : item))} placeholder="name" /><input aria-label={`变量 ${index + 1} 值`} value={variable.value} onChange={event => setVariables(current => current.map((item, at) => at === index ? { ...item, value: event.target.value } : item))} placeholder="value" /><button aria-label="删除变量" onClick={() => setVariables(current => current.filter((_, at) => at !== index))}><Trash2 size={13} /></button></div>)}<button className="http-ghost" onClick={() => void saveVariables()}><Save size={13} />加密保存变量</button><p className="http-note">请求和响应不会保存；变量通过 macOS 加密存储在本机。发送前请检查目标地址与认证头。</p></div><div className="http-send-footer"><button className="http-primary" disabled={busy || !request.url.trim()} onClick={() => void runReplay()}><Play size={14} />{busy ? '请求中…' : '发送请求'}</button><span>30 秒超时 · 文本响应最多 5 MB · 不自动跳转</span></div></section><section className={`http-panel http-result-panel ${responseExpanded ? "expanded" : ""}`}><div className="http-panel-heading"><strong>响应与断言</strong>{response && <div className="http-result-actions"><button className="http-ghost" onClick={() => setResponseExpanded(value => !value)}>{responseExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}{responseExpanded ? "恢复布局" : "放大响应"}</button><button className="http-ghost" onClick={() => void copyText(response.body)}><ClipboardCopy size={13} />复制响应</button></div>}</div>{response ? <><div className="http-response-summary"><span className={statusClass(response.status)}>{response.status} {response.statusText}</span><span>{Math.round(response.durationMs)} ms</span><span>{response.truncated ? '响应超过 5 MB，已截断' : '请求已完成'}</span></div><div className="http-detail-tabs"><button className={responseTab === 'body' ? 'active' : ''} onClick={() => setResponseTab('body')}>响应体</button><button className={responseTab === 'headers' ? 'active' : ''} onClick={() => setResponseTab('headers')}>响应头</button></div><div className="http-response-code">{responseTab === 'body' ? <CodeMirror value={prettyBody(response.body, response.headers.find(item => item.name.toLowerCase() === 'content-type')?.value)} extensions={codeExtensions} readOnly theme="none" basicSetup={codeSetup} /> : <pre>{formatHeaders(response.headers, revealSensitive)}</pre>}</div></> : <div className="http-response-empty">发送请求后在这里查看状态、耗时和响应</div>}<div className="http-assertions"><div className="http-section-heading"><strong>断言 {response && <small>{results.filter(item => item.passed).length}/{results.length} 通过</small>}</strong><button onClick={() => setAssertions(current => [...current, { id: crypto.randomUUID(), kind: 'exists', path: '$', expected: '' }])}><Plus size={13} />添加断言</button></div>{assertions.map(assertion => { const result = results.find(item => item.id === assertion.id); return <div className="http-assertion" key={assertion.id}><div className="http-assertion-inputs"><select aria-label="断言类型" value={assertion.kind} onChange={event => updateAssertion(assertion.id, { kind: event.target.value as Assertion['kind'] })}><option value="status">状态码等于</option><option value="duration">耗时不超过</option><option value="exists">JSONPath 存在</option><option value="equals">JSONPath 等于</option></select>{(assertion.kind === 'exists' || assertion.kind === 'equals') && <input aria-label="JSONPath" value={assertion.path} onChange={event => updateAssertion(assertion.id, { path: event.target.value })} placeholder="$.data.id" />}{assertion.kind !== 'exists' && <input aria-label="期望值" value={assertion.expected} onChange={event => updateAssertion(assertion.id, { expected: event.target.value })} placeholder={assertion.kind === 'duration' ? '毫秒' : '期望值'} />}<button aria-label="删除断言" onClick={() => setAssertions(current => current.filter(item => item.id !== assertion.id))}><Trash2 size={13} /></button></div>{result && <div className={`http-assertion-result ${result.passed ? 'pass' : 'fail'}`}>{result.passed ? <Check size={12} /> : <CircleAlert size={12} />}{result.message}</div>}</div> })}</div></section></div> : null}
    <div hidden={tab !== 'repeat'}><RepeatRequestTool request={request} resolveRequest={() => applyVariables(request, variables)} onEdit={() => setTab('replay')} /></div>
    {(error || notice) && <div className={`http-message ${error ? 'error' : ''}`} role={error ? 'alert' : 'status'}>{error ? <CircleAlert size={15} /> : <ShieldCheck size={15} />}{error || notice}</div>}
    {toast && <div className="toast"><Check size={15} />{toast}</div>}
  </main>
}
