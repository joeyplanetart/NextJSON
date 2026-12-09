import { test, expect } from 'bun:test'
import { curlToReplay, evaluateAssertions, harToReplay, parseHar, readJsonPath } from './httpTools'

test('imports HAR requests and removes credentials before replay', () => {
  const entries = parseHar(JSON.stringify({ log: { entries: [{ startedDateTime: '2026-12-09T01:00:00Z', time: 345, request: { method: 'POST', url: 'https://api.example.test/orders?limit=2', headers: [{ name: 'Authorization', value: 'Bearer secret' }, { name: 'Cookie', value: 'session=secret' }, { name: 'Content-Type', value: 'application/json' }], postData: { text: '{"id":42}' } }, response: { status: 201, statusText: 'Created', headers: [], content: { mimeType: 'application/json', text: '{"ok":true}', size: 11 } } }] } }))
  expect(entries).toHaveLength(1)
  expect(entries[0].host).toBe('api.example.test')
  expect(entries[0].durationMs).toBe(345)
  expect(entries[0].responseBody).toBe('{"ok":true}')
  expect(harToReplay(entries[0])).toEqual({ method: 'POST', url: 'https://api.example.test/orders?limit=2', headers: [{ name: 'Content-Type', value: 'application/json' }], body: '{"id":42}' })
  expect(() => parseHar('{')).toThrow('HAR 不是有效的 JSON')
})

test('parses browser cURL and evaluates status, time and JSONPath assertions', async () => {
  const request = await curlToReplay("curl 'https://api.example.test/items?limit=2' -H 'accept: application/json' --compressed")
  expect(request.url).toBe('https://api.example.test/items?limit=2')
  expect(request.headers[0]).toEqual({ name: 'accept', value: 'application/json' })
  expect(readJsonPath({ data: [{ 'odd.key': 7 }] }, "$.data[0]['odd.key']")).toEqual({ found: true, value: 7 })
  const results = evaluateAssertions({ status: 200, statusText: 'OK', durationMs: 100, headers: [], body: '{"data":{"id":7}}', truncated: false }, [
    { id: 's', kind: 'status', path: '', expected: '200' },
    { id: 't', kind: 'duration', path: '', expected: '200' },
    { id: 'p', kind: 'equals', path: '$.data.id', expected: '7' },
    { id: 'f', kind: 'exists', path: '$.missing', expected: '' },
  ])
  expect(results.map(item => item.passed)).toEqual([true, true, true, false])
})
