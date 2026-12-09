import { useEffect, useRef, useState } from 'react'
import { Check, Copy, ImagePlus, Pipette, Upload } from 'lucide-react'
import { contrastRatio, parseHex, rgbToHsl, toHex, type RGB } from './colors'
import './colorPicker.css'

const swatches = ['#7C8EFF', '#EF5B68', '#F6C65B', '#55C9A5', '#48A4E2', '#B58BE8', '#FFFFFF', '#10151E']
const updateByte = (value: string) => Math.max(0, Math.min(255, Number(value) || 0))

export default function ColorPickerTool() {
  const [rgb, setRgb] = useState<RGB>({ r: 124, g: 142, b: 255 })
  const [hexText, setHexText] = useState('#7C8EFF')
  const [alpha, setAlpha] = useState(100)
  const [imageName, setImageName] = useState('')
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const hsl = rgbToHsl(rgb)
  const hex = toHex(rgb)
  const formats = [
    { label: 'HEX', value: hex },
    { label: 'RGB', value: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` },
    { label: 'HSL', value: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)` },
    { label: 'RGBA', value: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${+(alpha / 100).toFixed(2)})` },
  ]
  const whiteContrast = contrastRatio(rgb, { r: 255, g: 255, b: 255 })
  const blackContrast = contrastRatio(rgb, { r: 0, g: 0, b: 0 })

  useEffect(() => () => { if (canvasRef.current) canvasRef.current.width = 0 }, [])
  const choose = (color: RGB) => { setRgb(color); setHexText(toHex(color)); setError('') }
  const copy = async (value: string, label: string) => {
    try {
      if (window.nextjson) window.nextjson.copy(value)
      else await navigator.clipboard.writeText(value)
      setToast(`${label}已复制`)
      window.setTimeout(() => setToast(''), 2200)
    } catch { setToast('复制失败') }
  }
  const pickScreen = async () => {
    const Picker = (window as Window & { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper
    if (!Picker) { setError('当前环境不支持屏幕取色，请使用色盘或导入图片'); return }
    try { const sampled = parseHex((await new Picker().open()).sRGBHex); if (sampled) choose(sampled) }
    catch (cause) { if (!(cause instanceof Error && cause.name === 'AbortError')) setError('屏幕取色失败') }
  }
  const loadImage = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > 20 * 1024 * 1024) { setError('请选择 20 MB 内的图片'); return }
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      const canvas = canvasRef.current
      if (!canvas) { URL.revokeObjectURL(url); return }
      const ratio = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight))
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
      canvas.getContext('2d', { willReadFrequently: true })?.drawImage(image, 0, 0, canvas.width, canvas.height)
      setImageName(file.name)
      setError('')
      URL.revokeObjectURL(url)
    }
    image.onerror = () => { setError('图片无法解码'); URL.revokeObjectURL(url) }
    image.src = url
  }
  const sample = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget
    const bounds = canvas.getBoundingClientRect()
    const x = Math.max(0, Math.min(canvas.width - 1, Math.floor((event.clientX - bounds.left) * canvas.width / bounds.width)))
    const y = Math.max(0, Math.min(canvas.height - 1, Math.floor((event.clientY - bounds.top) * canvas.height / bounds.height)))
    const pixel = canvas.getContext('2d', { willReadFrequently: true })?.getImageData(x, y, 1, 1).data
    if (pixel) { choose({ r: pixel[0], g: pixel[1], b: pixel[2] }); setAlpha(Math.round(pixel[3] / 255 * 100)) }
  }

  return <main className="color-tool"><div className="color-heading"><div><span className="eyebrow">DESIGN UTILITIES</span><h1>颜色选择器</h1><p>选择或采样颜色，查看 HEX、RGB、HSL 与透明度，复制到代码或设计稿。</p></div><Pipette size={27} /></div>
    <div className="color-grid"><section className="color-card"><div className="color-card-title"><Pipette size={17} /><strong>取色与调整</strong></div><div className="color-preview-checker"><div className="color-preview" style={{ backgroundColor: `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha / 100})` }}><strong>{hex}</strong><span>{alpha}% 不透明度</span></div></div><div className="color-controls"><div className="color-picker-row"><label className="color-native-label">色盘 <input type="color" aria-label="选择颜色" value={hex} onChange={event => { const value = parseHex(event.target.value); if (value) choose(value) }} /></label><label className="color-hex-label">HEX <input aria-label="HEX 颜色" value={hexText} spellCheck={false} onChange={event => { const value = event.target.value; setHexText(value); const parsed = parseHex(value); if (parsed) { setRgb(parsed); setError('') } }} onBlur={() => setHexText(hex)} /></label><button className="color-screen-button" onClick={() => void pickScreen()}><Pipette size={15} />屏幕取色</button></div><div className="color-channel-grid">{(['r', 'g', 'b'] as const).map(channel => <label key={channel}>{channel.toUpperCase()}<input type="number" min="0" max="255" aria-label={`${channel.toUpperCase()} 通道`} value={rgb[channel]} onChange={event => choose({ ...rgb, [channel]: updateByte(event.target.value) })} /></label>)}</div><label className="color-opacity">透明度 <span>{alpha}%</span><input type="range" min="0" max="100" value={alpha} onChange={event => setAlpha(Number(event.target.value))} /></label><div className="color-swatches">{swatches.map(item => <button key={item} title={item} aria-label={`选择 ${item}`} style={{ backgroundColor: item }} onClick={() => { const value = parseHex(item); if (value) choose(value) }} />)}</div></div></section>
      <section className="color-card"><div className="color-card-title"><strong>颜色值</strong><span>点击复制</span></div><div className="color-formats">{formats.map(format => <button key={format.label} onClick={() => void copy(format.value, format.label)}><span>{format.label}</span><code>{format.value}</code><Copy size={15} /></button>)}</div><div className="color-contrast"><strong>文字对比度 <small>按不透明色计算</small></strong><div><span style={{ color: '#fff', background: hex }}>白色文字 {whiteContrast.toFixed(2)}:1 {whiteContrast >= 4.5 ? '✓' : ''}</span><span style={{ color: '#000', background: hex }}>黑色文字 {blackContrast.toFixed(2)}:1 {blackContrast >= 4.5 ? '✓' : ''}</span></div><p>✓ 表示达到普通文字 4.5:1 的对比度参考值。</p></div></section></div>
    <section className="color-card color-image-card"><div className="color-card-title"><ImagePlus size={17} /><strong>从图片取色</strong><span>{imageName || '本地图片，不会上传'}</span></div><div className="color-image-content" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); loadImage(event.dataTransfer.files[0]) }}><input ref={inputRef} hidden type="file" accept="image/*" onChange={event => { loadImage(event.target.files?.[0]); event.target.value = '' }} /><canvas ref={canvasRef} hidden={!imageName} onClick={sample} aria-label="点击图片采样颜色" />{!imageName && <div className="color-image-empty"><Upload size={28} /><strong>拖入图片，或选择文件</strong><span>点击图片上的任意位置提取颜色</span></div>}<button onClick={() => inputRef.current?.click()}>{imageName ? '更换图片' : '选择图片'}</button></div></section>
    {error && <div className="color-error" role="alert">{error}</div>}{toast && <div className="toast"><Check size={15} />{toast}</div>}
  </main>
}
