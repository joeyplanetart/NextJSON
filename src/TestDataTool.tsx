import { useState } from 'react'
import { Check, Copy, Dices, RefreshCw } from 'lucide-react'
import { countries, formatAddress, generateAddresses, generateUuid, type ShipAddress } from './testData'
import './testData.css'

export default function TestDataTool({ kind = 'both' }: { kind?: 'uuid' | 'shipping' | 'both' }) {
  const [uuid, setUuid] = useState(generateUuid)
  const [addresses, setAddresses] = useState(generateAddresses)
  const [toast, setToast] = useState('')
  const copy = async (value: string, label: string) => {
    try {
      if (window.nextjson) window.nextjson.copy(value)
      else await navigator.clipboard.writeText(value)
      setToast(`${label}已复制，可直接粘贴`)
    } catch { setToast('复制失败') }
    window.setTimeout(() => setToast(''), 2500)
  }
  const field = (label: string, value: string) => <button className="sample-field" title={`复制 ${label}`} onClick={() => void copy(value, label)}><span>{label}</span><strong>{value || '—'}</strong><Copy size={13} /></button>
  const card = (address: ShipAddress, index: number) => {
    const country = countries.find(item => item.code === address.country)!
    return <article className="sample-address" key={address.id}>
      <header><span>地址 {index + 1}</span><button onClick={() => void copy(formatAddress(address), '整条地址')}><Copy size={14} />复制整条</button></header>
      <div className="sample-address-fields">
        {field('收件人', address.name)}
        {field('地址行 1', address.line1)}
        {field('城市', address.city)}
        {country.regionLabel && field(country.regionLabel, address.region)}
        {field(country.postalLabel, address.postalCode)}
        {field('Country', country.label)}
      </div>
    </article>
  }

  return <main className="sample-tool">
    <div className="sample-heading"><div><span className="eyebrow">QA TEST DATA</span><h1>{kind === 'uuid' ? 'UUID 生成' : kind === 'shipping' ? '收货地址生成' : '随机测试数据'}</h1><p>{kind === 'uuid' ? '生成 UUID v4，点击即可复制用于测试。' : kind === 'shipping' ? '生成 5 个国家的收货地址样本，点击字段即可复制。' : '快速生成 UUID v4 和 5 个国家的收货地址样本，点击字段即可复制。'}</p></div><Dices size={28} /></div>
    {kind !== 'shipping' && <section className="sample-card sample-uuid"><div className="sample-card-heading"><strong>UUID v4</strong><span>随机生成 · 可直接复制</span></div><div className="sample-uuid-body"><code aria-label="生成的 UUID">{uuid}</code><button onClick={() => void copy(uuid, 'UUID')}><Copy size={15} />复制</button><button className="sample-primary" onClick={() => setUuid(generateUuid())}><RefreshCw size={15} />重新生成</button></div></section>}{kind !== 'uuid' && <section className="sample-card sample-shipping"><div className="sample-card-heading"><div><strong>收货地址样本</strong><span>每个国家 2 条，共 10 条</span></div><button className="sample-primary" onClick={() => setAddresses(generateAddresses())}><RefreshCw size={15} />重新生成一批</button></div><p className="sample-notice">仅用于 QA 表单测试。地址符合常见字段格式，但街道与邮编未经过投递验证，请勿用于真实订单。</p>
      {countries.map(country => <section className="sample-country" key={country.code}><h2><span>{country.flag}</span>{country.label}<small>{country.code} · 2 条</small></h2><div className="sample-country-grid">{addresses.filter(address => address.country === country.code).map(card)}</div></section>)}
    </section>}
    {toast && <div className="toast"><Check size={15} />{toast}</div>}
  </main>
}
