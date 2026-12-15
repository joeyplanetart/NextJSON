import { useEffect, useState } from 'react'
import { Binary, Braces, CalendarClock, ChevronRight, Clock3, Code2, Dices, FileDiff as FileDiffIcon, FileJson2, Filter, Globe2, Image, Images, Layers3, Link2, MapPin, Network, Pipette, QrCode, Regex, Smartphone, Video } from 'lucide-react'
import DataTool from './App'
import ImageConverter from './ImageConverter'
import TimestampTool from './TimestampTool'
import CronTool from './CronTool'
import FileDiff from './FileDiff'
import QrCodeTool from './QrCodeTool'
import CurlConverterTool from './CurlConverterTool'
import MobileTransferTool from './MobileTransferTool'
import HttpInspectorTool from './HttpInspectorTool'
import RegexTool from './RegexTool'
import ColorPickerTool from './ColorPickerTool'
import TestDataTool from './TestDataTool'
import UrlCodecTool from './UrlCodecTool'
import Base64Tool from './Base64Tool'
import JsonPathTool from './JsonPathTool'
import IpInfoTool from './IpInfoTool'
import ScreenRecorderTool from './ScreenRecorderTool'
import ScrollScreenshotTool from './ScrollScreenshotTool'

type Tool = 'data' | 'jsonpath' | 'image' | 'qrcode' | 'transfer' | 'screenrecord' | 'scrollshot' | 'timestamp' | 'cron' | 'diff' | 'curl' | 'http' | 'regex' | 'color' | 'uuid' | 'shipping' | 'url' | 'base64' | 'ip'

export default function Workspace() {
  const [activeTool, setActiveTool] = useState<Tool>('data')
  const [curlSeed, setCurlSeed] = useState<{ text: string; id: number } | null>(null)
  const [recordingShortcut, setRecordingShortcut] = useState(0)

  useEffect(() => window.nextjson?.onRecordingShortcut(() => {
    setActiveTool('screenrecord')
    setRecordingShortcut(current => current + 1)
  }), [])

  useEffect(() => {
    const bridge = window.nextjson
    if (!bridge) return
    const unsubscribe = bridge.onOpenTool(tool => setActiveTool(tool))
    void bridge.consumePendingTool().then(tool => { if (tool) setActiveTool(tool) })
    return unsubscribe
  }, [])

  return <div className="app">
    <aside className="sidebar">
      <div className="sidebar-brand"><div className="brand-icon"><Braces size={19} strokeWidth={2.3} /></div><div><strong>Next<span>JSON</span></strong><small>TOOLBOX</small></div></div>
      <div className="sidebar-caption">工作空间</div>
      <div className="sidebar-group"><div className="sidebar-group-label">数据工具</div><button className={`sidebar-item ${activeTool === 'data' ? 'active' : ''}`} onClick={() => setActiveTool('data')}><FileJson2 size={17} /><span>JSON · YAML · XML</span>{activeTool === 'data' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'jsonpath' ? 'active' : ''}`} onClick={() => setActiveTool('jsonpath')}><Filter size={17} /><span>JSONPath 提取</span>{activeTool === 'jsonpath' && <ChevronRight size={14} />}</button></div>
      <div className="sidebar-group"><div className="sidebar-group-label">图片工具</div><button className={`sidebar-item ${activeTool === 'image' ? 'active' : ''}`} onClick={() => setActiveTool('image')}><Image size={17} /><span>格式转换</span>{activeTool === 'image' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'color' ? 'active' : ''}`} onClick={() => setActiveTool('color')}><Pipette size={17} /><span>颜色选择器</span>{activeTool === 'color' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'qrcode' ? 'active' : ''}`} onClick={() => setActiveTool('qrcode')}><QrCode size={17} /><span>二维码生成</span>{activeTool === 'qrcode' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'transfer' ? 'active' : ''}`} onClick={() => setActiveTool('transfer')}><Smartphone size={17} /><span>手机互传</span>{activeTool === 'transfer' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'scrollshot' ? 'active' : ''}`} onClick={() => setActiveTool('scrollshot')}><Images size={17} /><span>滚动截图</span>{activeTool === 'scrollshot' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'screenrecord' ? 'active' : ''}`} onClick={() => setActiveTool('screenrecord')}><Video size={17} /><span>屏幕录制</span>{activeTool === 'screenrecord' && <ChevronRight size={14} />}</button></div>
      <div className="sidebar-group"><div className="sidebar-group-label">时间工具</div><button className={`sidebar-item ${activeTool === 'timestamp' ? 'active' : ''}`} onClick={() => setActiveTool('timestamp')}><Clock3 size={17} /><span>时间戳转换</span>{activeTool === 'timestamp' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'cron' ? 'active' : ''}`} onClick={() => setActiveTool('cron')}><CalendarClock size={17} /><span>Cron 表达式</span>{activeTool === 'cron' && <ChevronRight size={14} />}</button></div>
      <div className="sidebar-group"><div className="sidebar-group-label">文件工具</div><button className={`sidebar-item ${activeTool === 'diff' ? 'active' : ''}`} onClick={() => setActiveTool('diff')}><FileDiffIcon size={17} /><span>文件比对</span>{activeTool === 'diff' && <ChevronRight size={14} />}</button></div>
      <div className="sidebar-group"><div className="sidebar-group-label">测试数据</div><button className={`sidebar-item ${activeTool === 'uuid' ? 'active' : ''}`} onClick={() => setActiveTool('uuid')}><Dices size={17} /><span>UUID 生成</span>{activeTool === 'uuid' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'shipping' ? 'active' : ''}`} onClick={() => setActiveTool('shipping')}><MapPin size={17} /><span>收货地址生成</span>{activeTool === 'shipping' && <ChevronRight size={14} />}</button></div>
      <div className="sidebar-group"><div className="sidebar-group-label">开发工具</div><button className={`sidebar-item ${activeTool === 'ip' ? 'active' : ''}`} onClick={() => setActiveTool('ip')}><Globe2 size={17} /><span>IP 信息查询</span>{activeTool === 'ip' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'url' ? 'active' : ''}`} onClick={() => setActiveTool('url')}><Link2 size={17} /><span>URL 编码与解码</span>{activeTool === 'url' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'base64' ? 'active' : ''}`} onClick={() => setActiveTool('base64')}><Binary size={17} /><span>Base64 编码与解码</span>{activeTool === 'base64' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'regex' ? 'active' : ''}`} onClick={() => setActiveTool('regex')}><Regex size={17} /><span>正则表达式</span>{activeTool === 'regex' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'curl' ? 'active' : ''}`} onClick={() => setActiveTool('curl')}><Code2 size={17} /><span>cURL 转代码</span>{activeTool === 'curl' && <ChevronRight size={14} />}</button><button className={`sidebar-item ${activeTool === 'http' ? 'active' : ''}`} onClick={() => setActiveTool('http')}><Network size={17} /><span>HAR · 接口测试</span>{activeTool === 'http' && <ChevronRight size={14} />}</button></div>
      <div className="sidebar-bottom"><Layers3 size={15} /><span>更多工具即将加入</span></div>
    </aside>
    <div className="app-main">
      <header className="topbar"><div className="topbar-page"><span className="topbar-dot" />{{ data: '数据查看与转换', jsonpath: 'JSONPath 提取', image: '图片格式转换', color: '颜色选择器', qrcode: '二维码生成', transfer: '手机互传', scrollshot: '滚动截图', screenrecord: '屏幕录制', timestamp: '时间戳转换', cron: 'Cron 表达式', uuid: 'UUID 生成', shipping: '收货地址生成', diff: '文件比对', regex: '正则表达式', url: 'URL 编码与解码', base64: 'Base64 编码与解码', ip: 'IP 信息查询', curl: 'cURL 转代码', http: 'HAR 分析与接口测试' }[activeTool]}<span className="topbar-separator">/</span><span className="topbar-file">NextJSON 工具集</span></div><div className="topbar-actions">{(activeTool === 'data' || activeTool === 'image' || activeTool === 'diff') && <span className="shortcut-hint">⌘ O 打开文件</span>}</div></header>
      <div className="tool-surface" hidden={activeTool !== 'data'}><DataTool active={activeTool === 'data'} /></div>
      <div className="tool-surface" hidden={activeTool !== 'jsonpath'}><JsonPathTool /></div>
      <div className="tool-surface" hidden={activeTool !== 'image'}><ImageConverter active={activeTool === 'image'} /></div>
      <div className="tool-surface" hidden={activeTool !== 'color'}><ColorPickerTool /></div>
      <div className="tool-surface" hidden={activeTool !== 'qrcode'}><QrCodeTool /></div>
      <div className="tool-surface" hidden={activeTool !== 'transfer'}><MobileTransferTool /></div>
      <div className="tool-surface" hidden={activeTool !== 'scrollshot'}><ScrollScreenshotTool active={activeTool === 'scrollshot'} /></div>
      <div className="tool-surface" hidden={activeTool !== 'screenrecord'}><ScreenRecorderTool active={activeTool === 'screenrecord'} shortcutSignal={recordingShortcut} /></div>
      <div className="tool-surface" hidden={activeTool !== 'timestamp'}><TimestampTool /></div>
      <div className="tool-surface" hidden={activeTool !== 'cron'}><CronTool /></div>
      <div className="tool-surface" hidden={activeTool !== 'uuid'}><TestDataTool kind="uuid" /></div>
      <div className="tool-surface" hidden={activeTool !== 'shipping'}><TestDataTool kind="shipping" /></div>
      <div className="tool-surface" hidden={activeTool !== 'diff'}><FileDiff active={activeTool === 'diff'} /></div>
      <div className="tool-surface" hidden={activeTool !== 'curl'}><CurlConverterTool onReplay={source => { setCurlSeed({ text: source, id: Date.now() }); setActiveTool('http') }} /></div>
      <div className="tool-surface" hidden={activeTool !== 'regex'}><RegexTool /></div>
      <div className="tool-surface" hidden={activeTool !== 'url'}><UrlCodecTool /></div>
      <div className="tool-surface" hidden={activeTool !== 'base64'}><Base64Tool /></div>
      <div className="tool-surface" hidden={activeTool !== 'ip'}><IpInfoTool active={activeTool === 'ip'} /></div>
      <div className="tool-surface" hidden={activeTool !== 'http'}><HttpInspectorTool curlSeed={curlSeed} /></div>
    </div>
  </div>
}
