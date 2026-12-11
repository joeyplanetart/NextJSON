import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Copy, ImageDown, Minus, Monitor, MousePointer2, Plus, RefreshCw, Scissors, Square, X } from 'lucide-react'
import { findScrollOverlap, type ScrollFrame } from './scrollStitch'
import './scrollScreenshot.css'

type CapturedFrame = ScrollFrame & { image: ImageData; overlap: number }
type Selection = { sourceId: string; rect: RecordingArea }
const maxHeight = 18_000
const maxPixels = 75_000_000
const zoomLevels = [25, 50, 75, 100, 125, 150, 200, 300, 400]

async function readFrame(bytes: Uint8Array): Promise<CapturedFrame> {
  const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width; canvas.height = bitmap.height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('无法处理截图画面')
    context.drawImage(bitmap, 0, 0)
    const image = context.getImageData(0, 0, canvas.width, canvas.height)
    return { width: canvas.width, height: canvas.height, data: image.data, image, overlap: 0 }
  } finally { bitmap.close() }
}

async function compose(frames: CapturedFrame[]) {
  if (!frames.length) throw new Error('还没有采集画面')
  const width = frames[0].width
  const height = frames.reduce((sum, frame, index) => sum + frame.height - (index ? frame.overlap : 0), 0)
  if (height > maxHeight || width * height > maxPixels) throw new Error('长图已超过尺寸上限，请减少采集段数或缩小选区')
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('无法创建长图画布')
  let position = 0
  for (const [index, frame] of frames.entries()) {
    if (index === 0) context.putImageData(frame.image, 0, 0)
    else context.putImageData(frame.image, 0, position - frame.overlap, 0, frame.overlap, frame.width, frame.height - frame.overlap)
    position += frame.height - (index ? frame.overlap : 0)
  }
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('无法导出 PNG 长图')), 'image/png'))
  return { blob, width, height }
}

async function composePreview(frames: CapturedFrame[]) {
  const width = frames[0].width
  const height = frames.reduce((sum, frame, index) => sum + frame.height - (index ? frame.overlap : 0), 0)
  const scale = Math.min(1, 900 / width, 1500 / height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('无法生成长图预览')
  let position = 0
  for (const [index, frame] of frames.entries()) {
    const source = document.createElement('canvas')
    source.width = frame.width; source.height = frame.height
    const sourceContext = source.getContext('2d')
    if (!sourceContext) throw new Error('无法处理截图画面')
    sourceContext.putImageData(frame.image, 0, 0)
    const skip = index ? frame.overlap : 0
    context.drawImage(source, 0, skip, frame.width, frame.height - skip, 0, position * scale, frame.width * scale, (frame.height - skip) * scale)
    position += frame.height - skip
  }
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('无法生成长图预览')), 'image/png'))
  return { blob, width, height, rasterWidth: canvas.width, rasterHeight: canvas.height }
}

export default function ScrollScreenshotTool({ active }: { active: boolean }) {
  const [sources, setSources] = useState<RecordingSource[]>([])
  const [permission, setPermission] = useState('unknown')
  const [sourceId, setSourceId] = useState('')
  const [selection, setSelection] = useState<Selection | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [count, setCount] = useState(0)
  const [result, setResult] = useState<{ url: string; blob: Blob; width: number; height: number } | null>(null)
  const [preview, setPreview] = useState<{ url: string; width: number; height: number; rasterWidth: number; rasterHeight: number } | null>(null)
  const [zoom, setZoom] = useState<number | 'fit'>('fit')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const selectionRef = useRef<Selection | null>(null)
  const sessionRef = useRef(false)
  const busyRef = useRef(false)
  const framesRef = useRef<CapturedFrame[]>([])
  const resultRef = useRef<string | null>(null)
  const previewRef = useRef<string | null>(null)
  const previewVersion = useRef(0)

  const clearPreview = () => {
    previewVersion.current++
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = null
    setPreview(null)
  }

  const updatePreview = async (frames: CapturedFrame[]) => {
    const version = ++previewVersion.current
    const image = await composePreview(frames)
    if (version !== previewVersion.current) return
    const url = URL.createObjectURL(image.blob)
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = url
    setPreview({ url, width: image.width, height: image.height, rasterWidth: image.rasterWidth, rasterHeight: image.rasterHeight })
  }

  const clearPreviousCapture = () => {
    framesRef.current = []
    setCount(0)
    clearPreview()
    if (resultRef.current) URL.revokeObjectURL(resultRef.current)
    resultRef.current = null
    setResult(null)
    setZoom('fit')
    window.nextjson?.updateScrollshotControls(false, 0, false)
  }

  const refresh = useCallback(async () => {
    if (!window.nextjson) return
    try {
      const list = await window.nextjson.scrollshotSources()
      const screens = list.sources.filter(item => item.kind === 'screen')
      setSources(screens); setPermission(list.permission)
      setSourceId(current => screens.some(item => item.id === current) ? current : screens[0]?.id || '')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '无法获取屏幕列表') }
  }, [])
  useEffect(() => { if (active) void refresh() }, [active, refresh])
  useEffect(() => { if (!active && !sessionRef.current) void window.nextjson?.hideScrollshotOutline() }, [active])
  useEffect(() => () => { if (resultRef.current) URL.revokeObjectURL(resultRef.current); if (previewRef.current) URL.revokeObjectURL(previewRef.current) }, [])
  useEffect(() => { window.nextjson?.updateScrollshotControls(capturing, count, busy) }, [capturing, count, busy])

  const capture = useCallback(async () => {
    const bridge = window.nextjson
    const selected = selectionRef.current
    if (!bridge || !selected || !sessionRef.current || busyRef.current) return false
    busyRef.current = true; setBusy(true); setError('')
    try {
      const frame = await readFrame(await bridge.captureScrollshot(selected.sourceId, selected.rect))
      const frames = framesRef.current
      if (frames.length) {
        const match = findScrollOverlap(frames.at(-1)!, frame)
        if (match.kind === 'duplicate') { setStatus('画面未滚动，跳过相同的一段'); return true }
        if (match.kind === 'none') { setError('没有找到可靠的重叠区域。请回到上一段附近，向下滚动约半屏后重试。'); return false }
        frame.overlap = match.overlap
      }
      const height = frames.reduce((sum, item, index) => sum + item.height - (index ? item.overlap : 0), 0) + frame.height - (frames.length ? frame.overlap : 0)
      if (height > maxHeight || frame.width * height > maxPixels || frames.length >= 20) throw new Error('已达到长图尺寸上限，请完成拼接')
      frames.push(frame)
      bridge.markScrollshotAccepted(frames.length)
      setCount(frames.length)
      setStatus(`第 ${frames.length} 段已采集，向下滚动约半屏后按 ⌘⇧8 继续`)
      try { await updatePreview(frames) }
      catch { setError('采集已保存，但预览更新失败；完成拼接后仍可导出原图') }
      return true
    } catch (cause) { setError(cause instanceof Error ? cause.message : '截图失败，请重试'); return false }
    finally { busyRef.current = false; setBusy(false) }
  }, [])
  useEffect(() => window.nextjson?.onScrollshotShortcut(() => { void capture() }), [capture])

  const chooseArea = async () => {
    if (!window.nextjson || !sourceId) return
    const previous = selectionRef.current
    setError('')
    try {
      await window.nextjson.hideScrollshotOutline()
      const next = await window.nextjson.selectRecordingArea(sourceId, selection?.sourceId === sourceId ? selection.rect : undefined)
      if (next) {
        clearPreviousCapture()
        await window.nextjson.showScrollshotOutline(next.sourceId, next.rect)
        setSelection(next); selectionRef.current = next; setSourceId(next.sourceId)
        setStatus('选区已确定。桌面上的青色虚线标出采集范围')
      } else if (previous) await window.nextjson.showScrollshotOutline(previous.sourceId, previous.rect)
    } catch (cause) { setError(cause instanceof Error ? cause.message : '框选失败') }
  }

  const start = async () => {
    if (!window.nextjson || !selectionRef.current || sessionRef.current) return
    setError(''); setStatus('正在准备首段截图…'); clearPreviousCapture()
    try {
      await window.nextjson.showScrollshotOutline(selectionRef.current.sourceId, selectionRef.current.rect)
      await window.nextjson.startScrollshot()
      sessionRef.current = true; setCapturing(true)
      setStatus('已开始采集。目标页面位于选区内时，点击选区边上的“截取”或按 ⌘⇧8')
    } catch (cause) { sessionRef.current = false; setCapturing(false); setError(cause instanceof Error ? cause.message : '无法开始截图') }
  }

  const finish = async () => {
    if (!window.nextjson || !sessionRef.current || !framesRef.current.length || busyRef.current) return
    sessionRef.current = false; setCapturing(false)
    await window.nextjson.stopScrollshot()
    setCount(0)
    window.nextjson.updateScrollshotControls(false, 0, false)
    try {
      const image = await compose(framesRef.current)
      const url = URL.createObjectURL(image.blob)
      if (resultRef.current) URL.revokeObjectURL(resultRef.current)
      resultRef.current = url
      setResult({ ...image, url }); setError(''); setStatus(`已拼接 ${framesRef.current.length} 段，可复制或保存 PNG`)
      framesRef.current = []
      clearPreview()
      setZoom('fit')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '拼接失败') }
  }

  const removeLast = () => {
    if (busyRef.current || !framesRef.current.length) return
    framesRef.current.pop()
    const next = framesRef.current.length
    if (next) void updatePreview(framesRef.current).catch(() => setError('预览更新失败；已保留剩余片段'))
    else clearPreview()
    window.nextjson?.markScrollshotAccepted(next)
    setCount(next); setError(''); setStatus(next ? `已移除上一段，当前保留 ${next} 段` : '已移除全部画面，按 ⌘⇧8 重新截取首段')
  }

  const closeSelection = async () => {
    if (!window.nextjson || busyRef.current) return
    if (sessionRef.current) await window.nextjson.stopScrollshot()
    else await window.nextjson.hideScrollshotOutline()
    sessionRef.current = false; setCapturing(false)
    selectionRef.current = null; setSelection(null)
    framesRef.current = []; setCount(0); clearPreview()
    setError(''); setStatus('选区已关闭')
  }

  useEffect(() => window.nextjson?.onScrollshotControlAction(action => {
    if (action === 'start') void start()
    else if (action === 'capture') void capture()
    else if (action === 'finish') void finish()
    else if (action === 'close') void closeSelection()
  }), [capture, start, finish, closeSelection])

  const copy = async () => {
    if (!result || !window.nextjson) return
    try { await window.nextjson.copyScrollshot(new Uint8Array(await result.blob.arrayBuffer())); setStatus('长图已复制，可粘贴到 Jira') }
    catch (cause) { setError(cause instanceof Error ? cause.message : '复制失败') }
  }
  const save = async () => {
    if (!result || !window.nextjson) return
    try {
      const name = `NextJSON-scroll-${new Date().toISOString().replace(/[:.]/g, '-')}.png`
      if (await window.nextjson.saveImage(new Uint8Array(await result.blob.arrayBuffer()), name, 'png')) setStatus('PNG 长图已保存')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '保存失败') }
  }

  const selectedSource = sources.find(source => source.id === (selection?.sourceId || sourceId))
  const imageWidth = result?.width || preview?.rasterWidth || 0
  const imageHeight = result?.height || preview?.rasterHeight || 0
  const changeZoom = (direction: -1 | 1) => {
    const current = zoom === 'fit' ? 100 : zoom
    const index = zoomLevels.indexOf(current)
    setZoom(zoomLevels[Math.max(0, Math.min(zoomLevels.length - 1, index + direction))])
  }
  const selectSource = (next: string) => {
    void window.nextjson?.hideScrollshotOutline()
    clearPreviousCapture()
    setSourceId(next); setSelection(null); selectionRef.current = null
    setStatus('已切换屏幕，请重新框选截图区域')
  }

  return <main className="scrollshot-tool">
    <header className="scrollshot-heading"><span className="eyebrow">QA EVIDENCE</span><h1>滚动截图</h1><p>框选需要截取的页面区域，逐屏向下滚动并采集，最后拼接为一张 PNG 长图。</p></header>
    {!window.nextjson ? <div className="scrollshot-note">请在 NextJSON Mac 应用中使用滚动截图。</div> : <>
      <div className="scrollshot-layout">
        <div className="scrollshot-steps">
          <section className="scrollshot-card"><div className="scrollshot-card-title"><Monitor size={18} /><strong>1 · 选择截图范围</strong><button onClick={() => void refresh()} disabled={capturing}><RefreshCw size={15} />刷新屏幕</button></div>
            {permission !== 'granted' && <p className="scrollshot-warning">需要在 macOS“屏幕录制”权限中允许 NextJSON，授权后可能需要重启应用。</p>}
            <div className="scrollshot-source-grid">{sources.map(source => <button className={`scrollshot-source ${sourceId === source.id ? 'selected' : ''}`} key={source.id} disabled={capturing} onClick={() => selectSource(source.id)}><span className="scrollshot-source-thumb">{source.thumbnail ? <img src={source.thumbnail} alt={`${source.name} 预览`} /> : <Monitor size={30} />}</span><span className="scrollshot-source-name"><Monitor size={14} />{source.name}{sourceId === source.id && <Check size={15} />}</span></button>)}</div>
            {!sources.length && <p>未找到屏幕，请检查屏幕录制权限后刷新。</p>}
            <div className="scrollshot-area-action"><button className="scrollshot-primary" disabled={!sourceId || capturing} onClick={() => void chooseArea()}><Scissors size={15} />{selection ? '调整选区' : '框选区域'}</button>{selection && <button disabled={busy} onClick={() => void closeSelection()}><X size={15} />关闭选区</button>}<span>{selection ? `已选 ${Math.round(selection.rect.width * 100)}% × ${Math.round(selection.rect.height * 100)}% · 桌面青色虚线标示范围` : '可在任一显示器框选，拖动边缘继续调整'}</span></div>
          </section>
          <section className="scrollshot-card"><div className="scrollshot-card-title"><MousePointer2 size={18} /><strong>2 · 滚动并采集</strong><span>{count} 段</span></div><p>开始后应用保持当前状态。请将目标页面放在选区内，点击边上的“截取”或按 <kbd>⌘⇧8</kbd> 截取首段；向下滚动约半个选区高度后再截取。边框和操作条在截图时会短暂隐藏。</p><div className="scrollshot-actions">{capturing ? <><button disabled={busy || count === 0} onClick={() => void finish()}><Square size={15} />开始拼接</button><button disabled={busy || count === 0} onClick={removeLast}>移除上一段</button><button disabled={busy} onClick={() => void closeSelection()}>取消并关闭</button></> : <button className="scrollshot-primary" disabled={!selection || busy} onClick={() => void start()}><ImageDown size={15} />开始采集</button>}</div></section>
          {status && <div className="scrollshot-status"><Check size={16} />{status}</div>}{error && <div className="scrollshot-error" role="alert">{error}</div>}
        </div>
        <section className="scrollshot-card scrollshot-result"><div className="scrollshot-card-title"><ImageDown size={18} /><strong>{result ? '长图预览' : preview ? '长图预览 · 采集中' : '采集范围预览'}</strong><span>{result ? `${result.width} × ${result.height} · ${(result.blob.size / 1024 / 1024).toFixed(1)} MB` : preview ? `${preview.width} × ${preview.height} · ${count} 段` : selection ? selectedSource?.name : '等待框选'}</span></div>
          {(result || preview) && <div className="scrollshot-zoom"><span>缩放</span><button aria-label="缩小预览" title="缩小预览" onClick={() => changeZoom(-1)}><Minus size={14} /></button><select aria-label="预览缩放比例" value={zoom} onChange={event => setZoom(event.target.value === 'fit' ? 'fit' : Number(event.target.value))}><option value="fit">适应窗口</option>{zoomLevels.map(level => <option key={level} value={level}>{level}%</option>)}</select><button aria-label="放大预览" title="放大预览" onClick={() => changeZoom(1)}><Plus size={14} /></button></div>}
          <div className={`scrollshot-preview ${zoom !== 'fit' && (result || preview) ? 'zoomed' : ''}`}>{result ? <img src={result.url} alt="滚动截图拼接结果" style={zoom === 'fit' ? undefined : { width: `${Math.round(imageWidth * zoom / 100)}px`, height: `${Math.round(imageHeight * zoom / 100)}px` }} /> : preview ? <img src={preview.url} alt="当前采集的长图预览" style={zoom === 'fit' ? undefined : { width: `${Math.round(imageWidth * zoom / 100)}px`, height: `${Math.round(imageHeight * zoom / 100)}px` }} /> : selectedSource?.thumbnail ? <div className="scrollshot-range-preview"><img src={selectedSource.thumbnail} alt={`${selectedSource.name} 截图范围预览`} />{selection && <i className="scrollshot-range" style={{ left: `${selection.rect.x * 100}%`, top: `${selection.rect.y * 100}%`, width: `${selection.rect.width * 100}%`, height: `${selection.rect.height * 100}%` }} />}</div> : <div className="scrollshot-preview-empty"><Monitor size={35} />选择屏幕并框选后，这里会显示采集范围</div>}</div>
          <div className="scrollshot-preview-footer">{result ? <><button className="scrollshot-primary" onClick={() => void copy()}><Copy size={15} />复制图片</button><button onClick={() => void save()}><ImageDown size={15} />保存 PNG</button></> : <span>{preview ? '预览随每段采集更新；点击“完成拼接”后可复制或保存原尺寸 PNG。' : selection ? '青色虚线对应桌面上的实际采集区域。' : '请先在左侧选择屏幕并框选范围。'}</span>}</div>
        </section>
      </div>
    </>}
  </main>
}
