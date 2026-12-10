import { useMemo, useState } from 'react'
import { ArrowLeftRight, Check, Copy, Link2, Trash2 } from 'lucide-react'
import { convertUrlText, explainUrlError, type UrlCodecDirection, type UrlCodecMode } from './urlCodec'
import './urlCodec.css'

const modes: { value: UrlCodecMode; label: string; hint: string }[] = [
  { value: 'url', label: '完整 URL', hint: '保留 : / ? & = # 等 URL 结构字符，适合处理整条链接。' },
  { value: 'component', label: '参数值 / 路径片段', hint: '编码 /、?、&、= 等特殊字符，适合单个参数值或路径片段。' },
  { value: 'form', label: '表单参数', hint: '按表单参数习惯把空格编码为 +；解码时也将 + 还原为空格。' },
]

export default function UrlCodecTool() {
  const [direction, setDirection] = useState<UrlCodecDirection>('encode')
  const [mode, setMode] = useState<UrlCodecMode>('url')
  const [input, setInput] = useState('')
  const [toast, setToast] = useState('')
  const result = useMemo(() => {
    try { return { output: convertUrlText(input, direction, mode), error: '' } }
    catch (error) { return { output: '', error: explainUrlError(error) } }
  }, [input, direction, mode])
  const copy = async () => {
    try {
      if (window.nextjson) window.nextjson.copy(result.output)
      else await navigator.clipboard.writeText(result.output)
      setToast('结果已复制')
    } catch { setToast('复制失败') }
    window.setTimeout(() => setToast(''), 2500)
  }
  const swap = () => {
    if (result.error || !result.output) return
    setInput(result.output)
    setDirection(direction === 'encode' ? 'decode' : 'encode')
  }

  return <main className="url-codec-tool">
    <div className="url-codec-heading"><div><span className="eyebrow">DEVELOPER UTILITIES</span><h1>URL 编码与解码</h1><p>处理整条 URL、单个参数值或表单参数；结果实时更新，可一键复制。</p></div><Link2 size={28} /></div>
    <section className="url-codec-card"><div className="url-codec-card-title"><Link2 size={17} /><strong>转换设置</strong></div><div className="url-codec-controls"><div className="url-codec-tabs" role="group" aria-label="转换方向"><button className={direction === 'encode' ? 'active' : ''} aria-pressed={direction === 'encode'} onClick={() => setDirection('encode')}>编码 Encode</button><button className={direction === 'decode' ? 'active' : ''} aria-pressed={direction === 'decode'} onClick={() => setDirection('decode')}>解码 Decode</button></div><label>处理范围<select value={mode} onChange={event => setMode(event.target.value as UrlCodecMode)}>{modes.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label></div><p className="url-codec-hint">{modes.find(item => item.value === mode)?.hint}</p></section>
    <div className="url-codec-grid"><section className="url-codec-card"><div className="url-codec-card-title"><strong>输入</strong><button onClick={() => setInput('')} disabled={!input}><Trash2 size={14} />清空</button></div><textarea aria-label="待转换文本" spellCheck={false} value={input} onChange={event => setInput(event.target.value)} placeholder={direction === 'encode' ? '粘贴完整 URL，例如：https://example.com/搜索?q=红茶#结果' : '粘贴要解码的内容，例如：https://example.com/%E6%90%9C%E7%B4%A2?q=%E7%BA%A2%E8%8C%B6'} /></section>
      <section className="url-codec-card"><div className="url-codec-card-title"><strong>结果</strong><button onClick={() => void copy()} disabled={!result.output || Boolean(result.error)}><Copy size={14} />复制结果</button></div><textarea aria-label="转换结果" spellCheck={false} readOnly value={result.output} placeholder={result.error ? '' : '转换结果将显示在这里'} />{result.error && <p className="url-codec-error" role="alert">{result.error}</p>}</section></div>
    <div className="url-codec-actions"><button onClick={swap} disabled={!result.output || Boolean(result.error)}><ArrowLeftRight size={15} />结果作为输入，反向转换</button></div>
    <p className="url-codec-note">完整 URL 模式会保留 : / ? # & = 等分隔符。若编码的是单个查询参数值，请切换到“参数值 / 路径片段”，否则其中的 &、# 等字符会被当作 URL 结构。表单参数模式将 + 视为空格。</p>
    {toast && <div className="toast"><Check size={15} />{toast}</div>}
  </main>
}
