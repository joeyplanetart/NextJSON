import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Box, Check, Copy, EyeOff, Hash, RotateCcw, Trash2, X } from 'lucide-react'
import './screenshotEditor.css'

type Point = { x: number; y: number }
type Tool = 'arrow' | 'box' | 'number' | 'blur'
type Mark = { tool: Tool; start: Point; end: Point; color: string; number?: number }

const colors = ['#ff4d5c', '#ffd54f', '#42d6a4', '#71a7ff']
const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value))

function paintMark(ctx: CanvasRenderingContext2D, mark: Mark, imageWidth: number, imageHeight: number) {
  const scale = Math.max(1, Math.min(imageWidth, imageHeight) / 450)
  const { start, end } = mark
  if (mark.tool === 'blur') {
    const x = Math.round(Math.min(start.x, end.x)), y = Math.round(Math.min(start.y, end.y))
    const width = Math.round(Math.abs(end.x - start.x)), height = Math.round(Math.abs(end.y - start.y))
    if (width < 2 || height < 2) return
    const block = Math.max(7, Math.round(12 * scale))
    const mosaic = document.createElement('canvas')
    mosaic.width = Math.max(1, Math.ceil(width / block))
    mosaic.height = Math.max(1, Math.ceil(height / block))
    const mosaicCtx = mosaic.getContext('2d')
    if (!mosaicCtx) return
    mosaicCtx.drawImage(ctx.canvas, x, y, width, height, 0, 0, mosaic.width, mosaic.height)
    ctx.save()
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(mosaic, 0, 0, mosaic.width, mosaic.height, x, y, width, height)
    ctx.restore()
    return
  }
  ctx.save()
  ctx.strokeStyle = mark.color
  ctx.fillStyle = mark.color
  ctx.lineWidth = Math.max(3, 3 * scale)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.shadowColor = 'rgba(0,0,0,.55)'
  ctx.shadowBlur = 3 * scale
  if (mark.tool === 'arrow') {
    const angle = Math.atan2(end.y - start.y, end.x - start.x)
    const head = 14 * scale
    ctx.beginPath()
    ctx.moveTo(start.x, start.y)
    ctx.lineTo(end.x, end.y)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(end.x, end.y)
    ctx.lineTo(end.x - head * Math.cos(angle - Math.PI / 6), end.y - head * Math.sin(angle - Math.PI / 6))
    ctx.lineTo(end.x - head * Math.cos(angle + Math.PI / 6), end.y - head * Math.sin(angle + Math.PI / 6))
    ctx.closePath()
    ctx.fill()
  } else if (mark.tool === 'box') {
    ctx.strokeRect(Math.min(start.x, end.x), Math.min(start.y, end.y), Math.abs(end.x - start.x), Math.abs(end.y - start.y))
  } else {
    const radius = 15 * scale
    ctx.beginPath()
    ctx.arc(start.x, start.y, radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.fillStyle = '#10151e'
    ctx.font = `bold ${18 * scale}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(mark.number), start.x, start.y + scale)
  }
  ctx.restore()
}

function draw(canvas: HTMLCanvasElement, source: HTMLImageElement, marks: Mark[], draft: Mark | null) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(source, 0, 0)
  for (const mark of marks) paintMark(ctx, mark, canvas.width, canvas.height)
  if (draft) paintMark(ctx, draft, canvas.width, canvas.height)
}

export default function ScreenshotEditor({ imageId, name, onClose, onCopied }: { imageId: string; name: string; onClose: () => void; onCopied: (message: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sourceRef = useRef<HTMLImageElement | null>(null)
  const dragRef = useRef<Point | null>(null)
  const [marks, setMarks] = useState<Mark[]>([])
  const [draft, setDraft] = useState<Mark | null>(null)
  const [tool, setTool] = useState<Tool>('arrow')
  const [color, setColor] = useState(colors[0])
  const [loading, setLoading] = useState(true)
  const [copying, setCopying] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    let url = ''
    async function load() {
      try {
        const bytes = await window.nextjson!.readTransferEditSource(imageId)
        if (cancelled) return
        url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
        const image = new Image()
        image.onload = () => {
          if (cancelled || !canvasRef.current) return
          sourceRef.current = image
          canvasRef.current.width = image.naturalWidth
          canvasRef.current.height = image.naturalHeight
          draw(canvasRef.current, image, [], null)
          setLoading(false)
        }
        image.onerror = () => setError('图片解码失败')
        image.src = url
      } catch (cause) { if (!cancelled) setError(cause instanceof Error ? cause.message : '无法打开图片') }
    }
    void load()
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url) }
  }, [imageId])

  useEffect(() => { if (canvasRef.current && sourceRef.current) draw(canvasRef.current, sourceRef.current, marks, draft) }, [marks, draft])
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); setMarks(current => current.slice(0, -1)) }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [onClose])

  const point = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = event.currentTarget
    const bounds = canvas.getBoundingClientRect()
    return { x: clamp((event.clientX - bounds.left) * canvas.width / bounds.width, canvas.width), y: clamp((event.clientY - bounds.top) * canvas.height / bounds.height, canvas.height) }
  }
  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (loading || error) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const start = point(event)
    if (tool === 'number') {
      const number = marks.filter(mark => mark.tool === 'number').length + 1
      setMarks(current => [...current, { tool, start, end: start, color, number }])
    } else {
      dragRef.current = start
      setDraft({ tool, start, end: start, color })
    }
  }
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current) setDraft({ tool, start: dragRef.current, end: point(event), color })
  }
  const up = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const start = dragRef.current
    dragRef.current = null
    setDraft(null)
    if (!start) return
    const end = point(event)
    if (Math.hypot(end.x - start.x, end.y - start.y) >= 4) setMarks(current => [...current, { tool, start, end, color }])
  }
  const copy = async () => {
    if (!canvasRef.current || !window.nextjson || loading) return
    setCopying(true); setError('')
    try {
      const blob = await new Promise<Blob>((resolve, reject) => canvasRef.current!.toBlob(value => value ? resolve(value) : reject(new Error('无法导出图片')), 'image/png'))
      const size = await window.nextjson.copyAnnotatedImage(new Uint8Array(await blob.arrayBuffer()))
      onCopied(`已复制 ${size.width} × ${size.height} 标注图片，可粘贴到 Jira`)
      onClose()
    } catch (cause) { setError(cause instanceof Error ? cause.message : '复制失败') }
    finally { setCopying(false) }
  }

  return <div className="screenshot-editor-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="screenshot-editor" role="dialog" aria-modal="true" aria-label={`标注 ${name}`}>
      <header><div><strong>截图证据标注</strong><span>{name} · 拖动绘制，编号直接点击</span></div><button className="screenshot-icon-button" onClick={onClose} aria-label="关闭标注"><X size={20} /></button></header>
      <div className="screenshot-toolbar" role="toolbar" aria-label="标注工具">
        {([['arrow', ArrowUpRight, '箭头'], ['box', Box, '方框'], ['number', Hash, '编号'], ['blur', EyeOff, '模糊敏感信息']] as const).map(([value, Icon, label]) => <button key={value} className={tool === value ? 'active' : ''} onClick={() => setTool(value)} aria-pressed={tool === value}><Icon size={16} />{label}</button>)}
        <div className="screenshot-colors" aria-label="标注颜色">{colors.map(item => <button key={item} aria-label={`${item} 颜色`} aria-pressed={color === item} className={color === item ? 'selected' : ''} style={{ background: item }} onClick={() => setColor(item)} />)}</div>
        <button disabled={!marks.length} onClick={() => setMarks(current => current.slice(0, -1))} title="撤销（⌘Z）"><RotateCcw size={16} />撤销</button>
        <button disabled={!marks.length} onClick={() => setMarks([])}><Trash2 size={16} />清空</button>
      </div>
      <div className="screenshot-stage">{loading && !error && <div className="screenshot-loading">正在打开图片…</div>}<canvas ref={canvasRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { dragRef.current = null; setDraft(null) }} aria-label="图片标注画布" /></div>
      <footer><span>{error || (tool === 'blur' ? '框选需要遮挡的内容，导出后会直接写入图片像素' : `${marks.length} 个标注 · 原图不会修改`)}</span><button className="screenshot-copy" disabled={loading || copying || Boolean(error)} onClick={() => void copy()}>{copying ? <Check size={16} /> : <Copy size={16} />}{copying ? '复制中…' : '复制标注图片'}</button></footer>
    </section>
  </div>
}
