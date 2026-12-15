import { useMemo, useState } from 'react'
import { ArrowLeftRight, Binary, Check, Copy, Trash2 } from 'lucide-react'
import { convertBase64, type Base64Direction, type Base64Variant } from './base64Codec'
import './urlCodec.css'

export default function Base64Tool() {
  const [direction, setDirection] = useState<Base64Direction>('encode')
  const [variant, setVariant] = useState<Base64Variant>('standard')
  const [input, setInput] = useState('')
  const [toast, setToast] = useState('')
  const result = useMemo(() => {
    try { return { output: convertBase64(input, direction, variant), error: '' } }
    catch (cause) { return { output: '', error: cause instanceof Error ? cause.message : '转换失败，请检查输入。' } }
  }, [input, direction, variant])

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
    setDirection(current => current === 'encode' ? 'decode' : 'encode')
  }

  return <main className="url-codec-tool">
    <div className="url-codec-heading"><div><span className="eyebrow">DEVELOPER UTILITIES</span><h1>Base64 编码与解码</h1><p>将 UTF-8 文本转换为 Base64，或把 Base64 还原为文本。</p></div><Binary size={28} /></div>
    <section className="url-codec-card"><div className="url-codec-card-title"><Binary size={17} /><strong>转换设置</strong></div><div className="url-codec-controls"><div className="url-codec-tabs" role="group" aria-label="转换方向"><button className={direction === 'encode' ? 'active' : ''} aria-pressed={direction === 'encode'} onClick={() => setDirection('encode')}>编码 Encode</button><button className={direction === 'decode' ? 'active' : ''} aria-pressed={direction === 'decode'} onClick={() => setDirection('decode')}>解码 Decode</button></div><label>格式<select value={variant} onChange={event => setVariant(event.target.value as Base64Variant)}><option value="standard">标准 Base64</option><option value="url-safe">URL 安全 Base64</option></select></label></div><p className="url-codec-hint">{variant === 'url-safe' ? '使用 - 和 _ 替代 + 和 /，编码结果省略末尾的 =，适合 URL 或 Token。' : '使用标准 Base64 字符集。解码时允许换行和空格。'}</p></section>
    <div className="url-codec-grid"><section className="url-codec-card"><div className="url-codec-card-title"><strong>输入</strong><button onClick={() => setInput('')} disabled={!input}><Trash2 size={14} />清空</button></div><textarea aria-label="待转换文本" spellCheck={false} value={input} onChange={event => setInput(event.target.value)} placeholder={direction === 'encode' ? '输入或粘贴要编码的文本，包括中文、Emoji 等' : '粘贴 Base64 字符串'} /></section><section className="url-codec-card"><div className="url-codec-card-title"><strong>结果</strong><button onClick={() => void copy()} disabled={!result.output || Boolean(result.error)}><Copy size={14} />复制结果</button></div><textarea aria-label="转换结果" spellCheck={false} readOnly value={result.output} placeholder={result.error ? '' : '转换结果将显示在这里'} />{result.error && <p className="url-codec-error" role="alert">{result.error}</p>}</section></div>
    <div className="url-codec-actions"><button onClick={swap} disabled={!result.output || Boolean(result.error)}><ArrowLeftRight size={15} />结果作为输入，反向转换</button></div>
    <p className="url-codec-note">内容只在本机处理。此工具按 UTF-8 文本解码；如果 Base64 表示图片或其他二进制文件，解码为文本时会提示格式错误。</p>
    {toast && <div className="toast"><Check size={15} />{toast}</div>}
  </main>
}
