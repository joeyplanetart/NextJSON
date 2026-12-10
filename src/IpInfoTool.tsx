import { useEffect, useState } from 'react'
import { Check, Copy, Globe2, Network, RefreshCw, Search } from 'lucide-react'
import type { IpLookupResult, LocalAddress } from './ipInfo'
import './ipInfo.css'

function IpDetails({ result, onCopy }: { result: IpLookupResult; onCopy: (text: string) => void }) {
  if (result.scope === 'private') return <div className="ip-private"><strong>{result.ip}</strong><p>这是局域网或保留地址，没有可查询的公网归属地。</p><button onClick={() => onCopy(result.ip)}><Copy size={14} />复制 IP</button></div>
  const fields = [
    ['国家 / 地区', [result.country, result.countryCode && `(${result.countryCode})`].filter(Boolean).join(' ')],
    ['省 / 州', result.region], ['城市', result.city], ['邮编', result.postal],
    ['运营商 ISP', result.isp], ['机构', result.org], ['ASN', result.asn ? `AS${result.asn}` : ''],
    ['时区', result.timezone], ['坐标', result.latitude !== null && result.longitude !== null ? `${result.latitude}, ${result.longitude}` : ''],
  ]
  return <><div className="ip-public-head"><div><span>公网 IP</span><strong>{result.ip}</strong><small>{result.type}</small></div><button onClick={() => onCopy(result.ip)}><Copy size={14} />复制 IP</button></div><div className="ip-fields">{fields.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value || '—'}</strong></div>)}</div></>
}

export default function IpInfoTool({ active }: { active: boolean }) {
  const [loaded, setLoaded] = useState(false)
  const [local, setLocal] = useState<LocalAddress[]>([])
  const [current, setCurrent] = useState<IpLookupResult | null>(null)
  const [currentLoading, setCurrentLoading] = useState(false)
  const [currentError, setCurrentError] = useState('')
  const [localError, setLocalError] = useState('')
  const [input, setInput] = useState('')
  const [searched, setSearched] = useState<IpLookupResult | null>(null)
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [toast, setToast] = useState('')

  const refresh = async () => {
    const bridge = window.nextjson
    if (!bridge) { setLocalError('本机 IP 仅在 Mac 应用中可用'); setCurrentError('公网 IP 查询仅在 Mac 应用中可用'); return }
    setCurrentLoading(true); setCurrentError(''); setLocalError('')
    const [localResult, currentResult] = await Promise.allSettled([bridge.localIpAddresses(), bridge.lookupIp()])
    if (localResult.status === 'fulfilled') setLocal(localResult.value)
    else setLocalError('无法读取本机网络接口')
    if (currentResult.status === 'fulfilled') setCurrent(currentResult.value)
    else { setCurrent(null); setCurrentError(currentResult.reason instanceof Error ? currentResult.reason.message : '公网 IP 查询失败') }
    setCurrentLoading(false)
  }
  useEffect(() => { if (active && !loaded) { setLoaded(true); void refresh() } }, [active, loaded])
  const search = async () => {
    const query = input.trim()
    if (!query) { setSearchError('请输入 IP 地址'); return }
    if (!window.nextjson) { setSearchError('请在 Mac 应用中查询'); return }
    setSearchLoading(true); setSearchError(''); setSearched(null)
    try { setSearched(await window.nextjson.lookupIp(query)) }
    catch (cause) { setSearchError(cause instanceof Error ? cause.message : '查询失败') }
    finally { setSearchLoading(false) }
  }
  const copy = async (text: string) => {
    try { if (window.nextjson) window.nextjson.copy(text); else await navigator.clipboard.writeText(text); setToast('IP 已复制') }
    catch { setToast('复制失败') }
    window.setTimeout(() => setToast(''), 2300)
  }

  return <main className="ip-tool"><div className="ip-heading"><div><span className="eyebrow">NETWORK UTILITIES</span><h1>IP 信息查询</h1><p>查看本机局域网地址和当前公网出口，也可查询指定 IP 的地区与网络信息。</p></div><Globe2 size={28} /></div>
    <div className="ip-grid"><section className="ip-card"><div className="ip-card-title"><Network size={17} /><strong>本机局域网 IP</strong><button onClick={() => void refresh()} disabled={currentLoading}><RefreshCw size={14} />刷新</button></div>{localError && <p className="ip-error">{localError}</p>}{local.length ? <div className="ip-local-list">{local.map(item => <div key={`${item.interface}-${item.address}`}><span>{item.interface} · {item.family}</span><code>{item.address}</code><button aria-label={`复制 ${item.address}`} onClick={() => void copy(item.address)}><Copy size={14} /></button></div>)}</div> : !localError && <div className="ip-empty">未找到活动网络接口地址</div>}</section>
      <section className="ip-card"><div className="ip-card-title"><Globe2 size={17} /><strong>当前公网 IP 与归属地</strong><span>{currentLoading ? '查询中…' : '通过第三方服务查询'}</span></div>{currentError ? <p className="ip-error">{currentError}</p> : current ? <IpDetails result={current} onCopy={text => void copy(text)} /> : <div className="ip-empty">{currentLoading ? '正在获取公网 IP…' : '等待查询'}</div>}</section></div>
    <section className="ip-card ip-lookup"><div className="ip-card-title"><Search size={17} /><strong>查询指定 IP</strong></div><div className="ip-search-form"><input aria-label="查询 IP 地址" value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') void search() }} placeholder="输入 IPv4 或 IPv6，例如 8.8.8.8" spellCheck={false} /><button disabled={searchLoading} onClick={() => void search()}><Search size={15} />{searchLoading ? '查询中…' : '查询'}</button></div>{searchError && <p className="ip-error" role="alert">{searchError}</p>}{searched && <IpDetails result={searched} onCopy={text => void copy(text)} />}</section>
    <p className="ip-note">局域网 IP 从 macOS 本机读取，不发送给查询服务。打开此工具后会向 ipwho.is 查询公网 IP；手动查询时会向该服务发送输入的公网 IP。地区与坐标是网络归属估计，不是设备的精确位置。</p>
    {toast && <div className="toast"><Check size={15} />{toast}</div>}
  </main>
}
