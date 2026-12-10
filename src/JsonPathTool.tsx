import { useEffect, useRef, useState } from 'react'
import { Braces, Check, Copy, FileUp, WandSparkles } from 'lucide-react'
import { extractJsonPath, MAX_JSON_SOURCE, type ExtractionResult } from './jsonPathExtract'
import { valueText } from './json'
import './jsonPathTool.css'

const sample = JSON.stringify({ orders: [{ id: 'A-101', total: 32, status: 'pending' }, { id: 'A-102', total: 89, status: 'paid' }, { id: 'A-103', total: 120, status: 'paid' }] }, null, 2)
const examples = [
  { label: '所有订单 ID', expression: '$.orders[*].id' },
  { label: '金额 ≥ 50', expression: '$.orders[?@.total >= 50]' },
  { label: '递归查找 ID', expression: '$..id' },
]

export default function JsonPathTool() {
  const [source, setSource] = useState(sample)
  const [expression, setExpression] = useState('$.orders[*].id')
  const [result, setResult] = useState<ExtractionResult | null>(null)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { setResult(extractJsonPath(source, expression)); setError('') }
      catch (cause) { setResult(null); setError(cause instanceof Error ? cause.message : '提取失败') }
    }, 220)
    return () => window.clearTimeout(timer)
  }, [source, expression])

  const copy = async (text: string, label: string) => {
    try {
      if (window.nextjson) window.nextjson.copy(text)
      else await navigator.clipboard.writeText(text)
      setToast(`${label}已复制`)
    } catch { setToast('复制失败') }
    window.setTimeout(() => setToast(''), 2500)
  }
  const loadFile = async (file?: File) => {
    if (!file) return
    if (file.size > MAX_JSON_SOURCE) { setError('JSON 文件不能超过 2 MB'); return }
    try { setSource(await file.text()) }
    catch { setError('读取文件失败') }
  }
  const prettify = () => {
    try { setSource(JSON.stringify(JSON.parse(source), null, 2)) }
    catch { setError('JSON 无效，无法美化') }
  }

  return <main className="jsonpath-tool">
    <div className="jsonpath-heading"><div><span className="eyebrow">DATA EXTRACTOR</span><h1>JSONPath 提取</h1><p>粘贴 JSON，输入路径表达式，实时查看匹配值与所在路径。</p></div><Braces size={28} /></div>
    <section className="jsonpath-card jsonpath-query"><div className="jsonpath-card-title"><strong>JSONPath 表达式</strong><span>以 $ 开头</span></div><input aria-label="JSONPath 表达式" value={expression} spellCheck={false} onChange={event => setExpression(event.target.value)} placeholder="例如：$.orders[?@.total >= 50].id" /><div className="jsonpath-examples">{examples.map(item => <button key={item.expression} onClick={() => setExpression(item.expression)}>{item.label}<code>{item.expression}</code></button>)}</div></section>
    <div className="jsonpath-grid"><section className="jsonpath-card"><div className="jsonpath-card-title"><strong>JSON 数据</strong><div><input ref={fileRef} hidden type="file" accept=".json,application/json" onChange={event => { void loadFile(event.target.files?.[0]); event.target.value = '' }} /><button onClick={() => fileRef.current?.click()}><FileUp size={14} />打开文件</button><button onClick={prettify}><WandSparkles size={14} />美化</button></div></div><textarea aria-label="JSON 数据" spellCheck={false} value={source} onChange={event => setSource(event.target.value)} placeholder="粘贴 JSON 数据" /></section>
      <section className="jsonpath-card jsonpath-results"><div className="jsonpath-card-title"><strong>提取结果</strong><div><span>{result ? `${result.total} 个匹配` : '等待有效输入'}</span><button disabled={!result?.total} onClick={() => void copy(JSON.stringify(result?.values, null, 2), '全部结果')}><Copy size={14} />复制全部结果</button></div></div>{error ? <div className="jsonpath-error" role="alert">{error}</div> : result?.total === 0 ? <div className="jsonpath-empty">没有匹配结果。请检查路径和 JSON 字段。</div> : <div className="jsonpath-result-list">{result?.matches.map((item, index) => <article key={`${item.path}-${index}`}><header><span>#{index + 1}</span><code title={item.path}>{item.path}</code><button title="复制路径" aria-label={`复制第 ${index + 1} 个匹配路径`} onClick={() => void copy(item.path, '路径')}><Copy size={13} /></button></header><div className="jsonpath-value"><pre>{valueText(item.value)}</pre><button title="复制值" aria-label={`复制第 ${index + 1} 个匹配值`} onClick={() => void copy(valueText(item.value), '值')}><Copy size={13} /></button></div></article>)}{result?.truncated && <p className="jsonpath-truncated">仅显示前 200 个匹配；“复制全部结果”包含全部 {result.total} 个值。</p>}</div>}</section></div>
    <p className="jsonpath-note">支持字段、数组索引、通配符、递归查找和条件筛选。输入最多 200 万字符，表达式最多 500 字符；查询设置了执行步数上限。数据只在本机处理。</p>
    {toast && <div className="toast"><Check size={15} />{toast}</div>}
  </main>
}
