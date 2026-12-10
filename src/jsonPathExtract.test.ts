import { expect, test } from 'bun:test'
import { extractJsonPath, MAX_DISPLAY_MATCHES } from './jsonPathExtract'

const data = JSON.stringify({ orders: [{ id: 'A-1', total: 10, active: false }, { id: 'A-2', total: 80, active: true }], meta: { id: null } })

test('extracts array values and normalized paths', () => {
  const result = extractJsonPath(data, '$.orders[*].id')
  expect(result.values).toEqual(['A-1', 'A-2'])
  expect(result.matches.map(item => item.path)).toEqual(["$['orders'][0]['id']", "$['orders'][1]['id']"])
})

test('supports filters and recursive lookups', () => {
  expect(extractJsonPath(data, '$.orders[?@.total > 50].id').values).toEqual(['A-2'])
  expect(extractJsonPath(data, '$..id').values).toEqual(['A-1', 'A-2', null])
})

test('accepts bracket notation for keys containing punctuation', () => {
  const result = extractJsonPath('{"a.b":{"value":42}}', '$["a.b"].value')
  expect(result.values).toEqual([42])
  expect(result.matches[0].path).toBe("$['a.b']['value']")
})

test('distinguishes false and null matches from no match', () => {
  expect(extractJsonPath(data, '$.orders[0].active').values).toEqual([false])
  expect(extractJsonPath(data, '$.meta.id').values).toEqual([null])
  expect(extractJsonPath(data, '$.missing').total).toBe(0)
})

test('reports JSON and JSONPath errors', () => {
  expect(() => extractJsonPath('{"a":', '$.a')).toThrow('JSON 解析错误')
  expect(() => extractJsonPath(data, '$.orders[')).toThrow('JSONPath 查询错误')
  expect(() => extractJsonPath(data, 'orders[*]')).toThrow('以 $ 开头')
})

test('limits display without dropping copied values', () => {
  const source = JSON.stringify({ items: Array.from({ length: MAX_DISPLAY_MATCHES + 5 }, (_, index) => index) })
  const result = extractJsonPath(source, '$.items[*]')
  expect(result.matches).toHaveLength(MAX_DISPLAY_MATCHES)
  expect(result.values).toHaveLength(MAX_DISPLAY_MATCHES + 5)
  expect(result.truncated).toBe(true)
})
