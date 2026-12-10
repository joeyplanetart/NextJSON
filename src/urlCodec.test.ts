import { expect, test } from 'bun:test'
import { convertUrlText, explainUrlError } from './urlCodec'

test('encodes and decodes Unicode and reserved characters in parameter values', () => {
  const input = '咖啡 & 茶/100%'
  const encoded = convertUrlText(input, 'encode', 'component')
  expect(encoded).toBe('%E5%92%96%E5%95%A1%20%26%20%E8%8C%B6%2F100%25')
  expect(convertUrlText(encoded, 'decode', 'component')).toBe(input)
})

test('preserves URL separators in complete URL mode', () => {
  expect(convertUrlText(':/?#&=', 'encode', 'url')).toBe(':/?#&=')
  expect(convertUrlText(':/?#&=', 'encode', 'component')).toBe('%3A%2F%3F%23%26%3D')
  const input = 'https://example.com/搜索?q=红 茶&n=1#结果'
  const encoded = convertUrlText(input, 'encode', 'url')
  expect(encoded).toContain('https://example.com/')
  expect(encoded).toContain('?q=')
  expect(encoded).toContain('&n=1#')
  expect(convertUrlText(encoded, 'decode', 'url')).toBe(input)
})

test('uses plus for spaces only in form mode', () => {
  expect(convertUrlText('a b+c', 'encode', 'form')).toBe('a+b%2Bc')
  expect(convertUrlText('a+b%2Bc', 'decode', 'form')).toBe('a b+c')
  expect(convertUrlText('a+b', 'decode', 'component')).toBe('a+b')
})

test('reports malformed percent escapes', () => {
  expect(() => convertUrlText('%E5%ZZ', 'decode', 'component')).toThrow(URIError)
  expect(explainUrlError(new URIError())).toContain('%')
})
