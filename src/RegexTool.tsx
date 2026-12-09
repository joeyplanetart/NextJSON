import { useEffect, useMemo, useState } from 'react'
import { Check, Code2, Copy, Search, WandSparkles } from 'lucide-react'
import type { RegexResult } from './regex'
import './regexTool.css'

const flagOptions = [
  { value: 'g', label: 'g 全局' },
  { value: 'i', label: 'i 忽略大小写' },
  { value: 'm', label: 'm 多行' },
  { value: 's', label: 's 点匹配换行' },
  { value: 'u', label: 'u Unicode' },
]
const emptyResult: RegexResult = { matches: [], replacement: '', truncated: false }

export default function RegexTool() {
  const [pattern, setPattern] = useState('(?<key>\\w+)=(?<value>\\d+)')
  const [flags, setFlags] = useState('g')
  const [source, setSource] = useState('user=42\norder=128\nstatus=200')
  const [replacement, setReplacement] = useState('$<key>: $<value>')
  const [result, setResult] = useState<RegexResult>(emptyResult)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState(0)
  const [toast, setToast] = useState('')

  useEffect(() => {
    setBusy(true)
    setError('')
    const worker = new Worker(new URL('./regexWorker.ts', import.meta.url), { type: 'module' })
    let finished = false
    const delay = window.setTimeout(() => worker.postMessage({ pattern, flags, source, replacement }), 120)
    const timeout = window.setTimeout(() => {
      if (finished) return
      finished = true
      worker.terminate()
      setError('表达式执行超时，请缩小测试文本或简化表达式')
      setResult(emptyResult)
      setBusy(false)
    }, 900)
    worker.onmessage = (event: MessageEvent<{ result?: RegexResult; error?: string }>) => {
      if (finished) return
      finished = true
      window.clearTimeout(timeout)
      setResult(event.data.result || emptyResult)
      setError(event.data.error || '')
      setSelected(0)
      setBusy(false)
      worker.terminate()
    }
    worker.onerror = () => {
      if (finished) return
      finished = true
      window.clearTimeout(timeout)
      setError('正则分析器无法启动')
      setBusy(false)
      worker.terminate()
    }
    return () => { finished = true; window.clearTimeout(delay); window.clearTimeout(timeout); worker.terminate() }
  }, [pattern, flags, source, replacement])

  const highlighted = useMemo(() => {
    const parts: React.ReactNode[] = []
    let cursor = 0
    for (const [index, match] of result.matches.entries()) {
      if (match.index < cursor) continue
      parts.push(source.slice(cursor, match.index))
      if (match.end > match.index) parts.push(<mark key={index} className={selected === index ? 'active' : ''}>{source.slice(match.index, match.end)}</mark>)
      cursor = match.end
    }
    parts.push(source.slice(cursor))
    return parts
  }, [result.matches, selected, source])

  const copy = async (value: string, label: string) => {
    try {
      if (window.nextjson) window.nextjson.copy(value)
      else await navigator.clipboard.writeText(value)
      setToast(`${label}已复制`)
      window.setTimeout(() => setToast(''), 2200)
    } catch { setToast('复制失败') }
  }
  const toggleFlag = (value: string) => setFlags(current => flagOptions.map(option => option.value).filter(flag => flag === value ? !current.includes(flag) : current.includes(flag)).join(''))

  return <main className="regex-tool">
    <div className="regex-heading"><div><span className="eyebrow">TEXT TESTING</span><h1>正则表达式</h1><p>实时测试 JavaScript 正则，查看匹配位置、捕获分组和替换预览。</p></div><Code2 size={27} /></div>
    <section className="regex-card regex-pattern-card"><div className="regex-card-title"><Search size={17} /><strong>表达式</strong><button onClick={() => void copy(`/${pattern}/${flags}`, '表达式')}><Copy size={14} />复制表达式</button></div><div className="regex-pattern-input"><span>/</span><input aria-label="正则表达式" spellCheck={false} value={pattern} onChange={event => setPattern(event.target.value)} placeholder="输入正则表达式" /><span>/{flags}</span></div><div className="regex-flags">{flagOptions.map(option => <button key={option.value} aria-pressed={flags.includes(option.value)} className={flags.includes(option.value) ? 'active' : ''} onClick={() => toggleFlag(option.value)}>{option.label}</button>)}</div>{error && <div className="regex-error" role="alert">{error}</div>}</section>
    <div className="regex-grid"><section className="regex-card"><div className="regex-card-title"><strong>测试文本</strong><span>{source.length.toLocaleString()} 字符</span></div><textarea className="regex-source" aria-label="测试文本" spellCheck={false} value={source} onChange={event => setSource(event.target.value)} placeholder="粘贴需要测试的文本" /></section><section className="regex-card"><div className="regex-card-title"><strong>匹配高亮</strong><span>{busy ? '分析中…' : `${result.matches.length}${result.truncated ? '+' : ''} 个匹配`}</span></div><div className="regex-preview" aria-label="匹配高亮预览">{source ? highlighted : <span className="regex-placeholder">输入测试文本后显示匹配</span>}</div></section></div>
    <section className="regex-card regex-matches"><div className="regex-card-title"><strong>匹配详情</strong><span>{result.truncated ? '仅显示前 500 项' : '点击匹配查看分组'}</span></div><div className="regex-match-list">{result.matches.length ? result.matches.map((match, index) => <button key={index} className={selected === index ? 'active' : ''} onClick={() => setSelected(index)}><span className="regex-match-index">#{index + 1}</span><span className="regex-match-text">{match.text || '（零宽匹配）'}</span><span className="regex-match-location">第 {match.line} 行 · 第 {match.column} 列</span></button>) : <div className="regex-empty">{busy ? '正在分析…' : error ? '请修正表达式后重试' : '暂无匹配'}</div>}</div>{result.matches[selected] && <div className="regex-captures"><strong>捕获分组</strong>{result.matches[selected].groups.length ? result.matches[selected].groups.map((value, index) => <div key={index}><code>${index + 1}</code><span>{value === undefined ? '未匹配' : value || '（空字符串）'}</span></div>) : <span>此匹配没有捕获分组</span>}{Object.entries(result.matches[selected].namedGroups).map(([name, value]) => <div key={name}><code>{name}</code><span>{value === undefined ? '未匹配' : value || '（空字符串）'}</span></div>)}</div>}</section>
    <section className="regex-card regex-replace"><div className="regex-card-title"><WandSparkles size={17} /><strong>替换预览</strong><button disabled={Boolean(error)} onClick={() => void copy(result.replacement, '替换结果')}><Copy size={14} />复制结果</button></div><label>替换为 <input aria-label="替换表达式" spellCheck={false} value={replacement} onChange={event => setReplacement(event.target.value)} placeholder="支持 $1、$<name> 等 JavaScript 替换语法" /></label><pre>{result.replacement}</pre></section>
    <p className="regex-note">使用当前系统的 JavaScript 正则语法；不执行网络请求。复杂表达式超过 900 毫秒会自动停止，匹配列表最多展示 500 项。</p>
    {toast && <div className="toast"><Check size={15} />{toast}</div>}
  </main>
}
