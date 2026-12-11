import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Download, FolderOpen, ImagePlus, Link2, Pencil, QrCode, Smartphone, Square, Upload, Wifi } from 'lucide-react'
import { toDataURL } from 'qrcode'
import ScreenshotEditor from './ScreenshotEditor'
import './mobileTransfer.css'

const emptyState: TransferState = { active: false, port: 0, token: '', addresses: [], files: [] }
const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/heic', 'image/heif']

function fileSize(bytes: number) { return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB` }

export default function MobileTransferTool() {
  const computer = window.nextjson?.platform === 'win32' ? 'Windows' : 'Mac'
  const fileManager = window.nextjson?.platform === 'win32' ? '文件资源管理器' : 'Finder'
  const [state, setState] = useState<TransferState>(emptyState)
  const [address, setAddress] = useState('')
  const [qr, setQr] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)
  const [copyBusy, setCopyBusy] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!window.nextjson) return
    void window.nextjson.transferState().then(setState).catch(() => setError('无法读取传输状态'))
    return window.nextjson.onTransferUpdate(setState)
  }, [])
  useEffect(() => { if (!state.addresses.includes(address)) setAddress(state.addresses[0] || '') }, [state.addresses, address])
  const url = state.active && address ? `http://${address}:${state.port}/t/${state.token}` : ''
  useEffect(() => {
    let cancelled = false
    if (!url) { setQr(''); return }
    void toDataURL(url, { width: 340, margin: 2, color: { dark: '#16233bff', light: '#ffffffff' } }).then(image => { if (!cancelled) setQr(image) }).catch(() => { if (!cancelled) setError('二维码生成失败') })
    return () => { cancelled = true }
  }, [url])

  const incoming = state.files.filter(file => file.direction === 'incoming').reverse()
  const outgoing = state.files.filter(file => file.direction === 'outgoing').reverse()
  const latestIncomingId = incoming[0]?.id || ''
  useEffect(() => { setSelectedId(latestIncomingId) }, [latestIncomingId])
  useEffect(() => {
    let cancelled = false
    let objectUrl = ''
    if (!selectedId || !window.nextjson) { setPreview(''); return }
    void window.nextjson.readTransferImage(selectedId).then(item => {
      if (cancelled || !item || item.type === 'image/heic') return
      objectUrl = URL.createObjectURL(new Blob([new Uint8Array(item.bytes)], { type: item.type }))
      setPreview(objectUrl)
    }).catch(() => setPreview(''))
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); setPreview('') }
  }, [selectedId])

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(value => value === message ? '' : value), 2500) }
  const action = async (kind: 'start' | 'stop') => {
    if (!window.nextjson) return
    setBusy(true); setError('')
    try { setState(await (kind === 'start' ? window.nextjson.startTransfer() : window.nextjson.stopTransfer())) }
    catch (cause) { setError(cause instanceof Error ? cause.message : '操作失败') }
    finally { setBusy(false) }
  }
  const addFiles = async (files: FileList | File[]) => {
    if (!window.nextjson || !state.active) return
    setBusy(true); setError('')
    let added = 0
    for (const file of Array.from(files)) {
      if (!allowedTypes.includes(file.type) || file.size > 20 * 1024 * 1024) { setError(`${file.name}：仅支持 20 MB 内的 PNG、JPG、WebP、GIF、HEIC`); continue }
      try { await window.nextjson.addTransferImage(new Uint8Array(await file.arrayBuffer()), file.name); added++ }
      catch (cause) { setError(`${file.name}：${cause instanceof Error ? cause.message : '添加失败'}`) }
    }
    if (added) notify(`已添加 ${added} 张图片`)
    setBusy(false)
  }
  const copyUrl = async () => {
    try { if (window.nextjson) window.nextjson.copy(url); else await navigator.clipboard.writeText(url); notify('连接地址已复制') }
    catch { setError('复制地址失败') }
  }
  const reveal = async (id: string) => {
    try { await window.nextjson?.revealTransferImage(id) }
    catch (cause) { setError(cause instanceof Error ? cause.message : `无法在${fileManager}中显示图片`) }
  }
  const copyImage = async (id: string) => {
    if (!window.nextjson || !id) return
    setCopyBusy(true); setError('')
    try {
      const size = await window.nextjson.copyTransferImage(id)
      notify(`已复制 ${size.width} × ${size.height} 图片，可粘贴到 Jira`)
    } catch (cause) { setError(cause instanceof Error ? cause.message : '复制图片失败') }
    finally { setCopyBusy(false) }
  }

  return <main className="transfer-tool">
    <div className="transfer-heading"><div><span className="eyebrow">LOCAL TRANSFER</span><h1>手机互传</h1><p>手机扫码上传截图，或从 {computer} 发送图片到 iPhone、Android。两端需连接同一局域网。</p></div><Smartphone size={27} /></div>
    {!window.nextjson ? <div className="transfer-desktop-note">请在 NextJSON 桌面应用中使用手机互传。</div> : <>
      <section className="transfer-card transfer-connect"><div className="transfer-card-title"><Wifi size={17} /><strong>局域网会话</strong><span className={state.active ? 'transfer-live' : ''}>{state.active ? '共享中' : '未开启'}</span></div>
        {!state.active ? <div className="transfer-start"><p>开启后手机扫描二维码即可连接。手机上传的图片会自动保存到 {computer} 的“下载”文件夹。</p><button className="transfer-primary" disabled={busy} onClick={() => void action('start')}><Wifi size={16} />开启手机互传</button></div> : <div className="transfer-connected"><div className="transfer-qr">{qr ? <img src={qr} alt="手机连接二维码" /> : <QrCode size={70} />}</div><div className="transfer-connect-info"><h2>手机扫码连接</h2><p>使用 iPhone 相机或 Android 相机扫描。也可以复制地址到手机浏览器打开。</p>{state.addresses.length > 1 && <label>{computer} 网络地址 <select value={address} onChange={event => setAddress(event.target.value)}>{state.addresses.map(item => <option key={item} value={item}>{item}</option>)}</select></label>}{url ? <div className="transfer-url"><Link2 size={15} /><span>{url}</span><button onClick={() => void copyUrl()} aria-label="复制连接地址"><Copy size={15} /></button></div> : <p className="transfer-no-network">未找到局域网地址，请检查 Wi-Fi 连接。</p>}<button className="transfer-stop" disabled={busy} onClick={() => void action('stop')}><Square size={14} />停止共享</button></div></div>}
      </section>
      <div className="transfer-grid"><section className="transfer-card"><div className="transfer-card-title"><Download size={17} /><strong>手机 → {computer}</strong><span>{incoming.length} 张已保存</span></div><div className="transfer-list">{incoming.length ? incoming.map(file => <button className={`transfer-row ${selectedId === file.id ? 'selected' : ''}`} key={file.id} onClick={() => setSelectedId(file.id)}><span className="transfer-file-icon"><ImagePlus size={17} /></span><span className="transfer-file-meta"><strong>{file.name}</strong><small>{fileSize(file.size)} · {new Date(file.createdAt).toLocaleTimeString('zh-CN')}</small></span><span className="transfer-saved"><Check size={12} />已保存到下载</span></button>) : <div className="transfer-empty">手机上传的截图会自动保存到“下载”文件夹，并显示在这里</div>}</div>{incoming.length > 0 && <div className="transfer-selected">{preview ? <img src={preview} alt={incoming.find(file => file.id === selectedId)?.name || '图片预览'} /> : <div className="transfer-preview-empty">预览暂不可用</div>}<div className="transfer-selected-actions"><button className="transfer-primary" disabled={!selectedId || copyBusy} onClick={() => void copyImage(selectedId)}><Copy size={15} />{copyBusy ? '复制中…' : '复制图片'}</button><button className="transfer-primary transfer-secondary" disabled={!selectedId} onClick={() => setEditingId(selectedId)}><Pencil size={15} />标注后复制</button><button className="transfer-primary transfer-secondary" onClick={() => void reveal(selectedId)}><FolderOpen size={15} />在 {fileManager} 中显示</button></div></div>}</section>
        <section className="transfer-card"><div className="transfer-card-title"><Upload size={17} /><strong>{computer} → 手机</strong><span>{outgoing.length} 张</span></div><div className="transfer-send" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void addFiles(event.dataTransfer.files) }}><input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif" multiple hidden onChange={event => { if (event.target.files) void addFiles(event.target.files); event.target.value = '' }} /><ImagePlus size={31} /><strong>拖入图片，或选择文件</strong><span>手机页面会自动显示，可下载或保存到照片</span><button className="transfer-primary" disabled={!state.active || busy} onClick={() => fileRef.current?.click()}>选择图片</button></div><div className="transfer-list transfer-outgoing">{outgoing.map(file => <div className="transfer-row" key={file.id}><span className="transfer-file-icon"><ImagePlus size={17} /></span><span className="transfer-file-meta"><strong>{file.name}</strong><small>{fileSize(file.size)}</small></span><Check size={15} /></div>)}</div></section></div>
      <p className="transfer-footnote">仅在可信任的局域网使用；访问二维码的人可以收发本次会话中的图片。停止共享只清除会话缓存，已保存到“下载”的图片仍会保留。单张上限 20 MB，最多显示最近 20 张；闲置 60 分钟后自动结束。</p>
      {error && <div className="transfer-error" role="alert">{error}</div>}{toast && <div className="toast"><Check size={15} />{toast}</div>}
      {editingId && <ScreenshotEditor key={editingId} imageId={editingId} name={incoming.find(file => file.id === editingId)?.name || '图片'} onClose={() => setEditingId('')} onCopied={notify} />}
    </>}
  </main>
}
