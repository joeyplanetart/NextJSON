const { test, expect } = require('bun:test')
const { localAddresses, isNonPublicIp, lookupIp } = require('./ipLookup.cjs')

test('reads non-loopback local interfaces and prioritizes IPv4', () => {
  const result = localAddresses({ en0: [{ address: '192.168.1.23', family: 'IPv4', internal: false }, { address: 'fe80::1234', family: 'IPv6', internal: false }], lo0: [{ address: '127.0.0.1', family: 'IPv4', internal: true }] })
  expect(result).toEqual([{ interface: 'en0', address: '192.168.1.23', family: 'IPv4' }])
})

test('does not send private addresses to the lookup service', async () => {
  expect(isNonPublicIp('10.1.2.3')).toBe(true)
  expect(isNonPublicIp('172.20.1.1')).toBe(true)
  expect(isNonPublicIp('192.168.1.1')).toBe(true)
  expect(isNonPublicIp('192.0.2.1')).toBe(true)
  expect(isNonPublicIp('::ffff:192.168.1.1')).toBe(true)
  expect(isNonPublicIp('8.8.8.8')).toBe(false)
  const result = await lookupIp('192.168.1.1', () => { throw new Error('must not fetch') })
  expect(result).toEqual({ scope: 'private', ip: '192.168.1.1' })
})

test('looks up current or specified public IP through the fixed HTTPS service', async () => {
  const called = []
  const fetcher = async (url, options) => { called.push({ url, options }); return { ok: true, json: async () => ({ success: true, ip: '8.8.8.8', type: 'IPv4', country: 'United States', country_code: 'US', region: 'California', city: 'San Jose', connection: { isp: 'Google', asn: 15169 } }) } }
  const result = await lookupIp('8.8.8.8', fetcher)
  expect(called[0].url).toBe('https://ipwho.is/8.8.8.8')
  expect(called[0].options.redirect).toBe('error')
  expect(result).toMatchObject({ scope: 'public', ip: '8.8.8.8', city: 'San Jose', isp: 'Google', asn: 15169 })
  await lookupIp('', fetcher)
  expect(called[1].url).toBe('https://ipwho.is/')
})

test('rejects malformed IP input and provider failures', async () => {
  await expect(lookupIp('https://example.com')).rejects.toThrow('IP')
  await expect(lookupIp('8.8.8.8', async () => ({ ok: false, status: 429 }))).rejects.toThrow('429')
  await expect(lookupIp('8.8.8.8', async () => ({ ok: true, json: async () => ({ success: false, message: 'Reserved' }) }))).rejects.toThrow('Reserved')
})
