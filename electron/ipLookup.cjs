const os = require('node:os')
const { isIP } = require('node:net')

function localAddresses(interfaces = os.networkInterfaces()) {
  const result = []
  for (const [name, items] of Object.entries(interfaces)) {
    for (const item of items || []) {
      if (!item || item.internal || !isIP(item.address)) continue
      if (item.family === 'IPv6' && item.address.toLowerCase().startsWith('fe80:')) continue
      result.push({ interface: name, address: item.address, family: item.family })
    }
  }
  return result.sort((a, b) => Number(b.family === 'IPv4') - Number(a.family === 'IPv4') || a.interface.localeCompare(b.interface))
}

function isNonPublicIp(ip) {
  const version = isIP(ip)
  if (version === 4) {
    const [a, b, c] = ip.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)
  }
  if (version === 6) {
    const lower = ip.toLowerCase()
    const mappedIpv4 = lower.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/)
    if (mappedIpv4) return isNonPublicIp(mappedIpv4[1])
    return lower === '::' || lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb') || lower.startsWith('ff') || lower.startsWith('2001:db8:')
  }
  return false
}

async function lookupIp(input = '', fetcher = fetch) {
  if (typeof input !== 'string' || input.length > 64) throw new Error('请输入有效的 IPv4 或 IPv6 地址')
  const ip = input.trim()
  if (ip && !isIP(ip)) throw new Error('请输入有效的 IPv4 或 IPv6 地址，不支持域名或 URL')
  if (ip && isNonPublicIp(ip)) return { scope: 'private', ip }
  let response
  try {
    response = await fetcher(`https://ipwho.is/${ip}`, { signal: AbortSignal.timeout(8000), redirect: 'error', headers: { accept: 'application/json' } })
  } catch (cause) {
    if (cause?.name === 'TimeoutError' || cause?.name === 'AbortError') throw new Error('查询超时，请稍后重试')
    throw new Error('无法连接 IP 查询服务，请检查网络')
  }
  if (!response.ok) throw new Error(`IP 查询服务返回 HTTP ${response.status}`)
  let data
  try { data = await response.json() } catch { throw new Error('IP 查询服务返回的数据无效') }
  if (!data || data.success !== true || !isIP(data.ip)) throw new Error(data?.message || '未找到该 IP 的信息')
  const string = value => typeof value === 'string' ? value : ''
  return {
    scope: 'public', ip: data.ip, type: string(data.type), country: string(data.country), countryCode: string(data.country_code),
    region: string(data.region), city: string(data.city), postal: string(data.postal),
    latitude: typeof data.latitude === 'number' ? data.latitude : null,
    longitude: typeof data.longitude === 'number' ? data.longitude : null,
    isp: string(data.connection?.isp), org: string(data.connection?.org),
    asn: Number.isInteger(data.connection?.asn) ? data.connection.asn : null,
    timezone: string(data.timezone?.id),
  }
}

module.exports = { localAddresses, isNonPublicIp, lookupIp }
