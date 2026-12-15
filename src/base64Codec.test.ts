import { expect, test } from 'bun:test'
import { convertBase64 } from './base64Codec'

test('round-trips UTF-8 text and preserves whitespace', () => {
  const input = '你好 🌍\n café  '
  expect(convertBase64(convertBase64(input, 'encode', 'standard'), 'decode', 'standard')).toBe(input)
})

test('uses URL-safe alphabet without padding', () => {
  const input = '~~?'
  const encoded = convertBase64(input, 'encode', 'url-safe')
  expect(encoded).not.toMatch(/[+/=]/)
  expect(convertBase64(encoded, 'decode', 'url-safe')).toBe(input)
})

test('accepts wrapped Base64 but rejects malformed input and non-UTF-8 bytes', () => {
  expect(convertBase64('aGVs\nbG8=', 'decode', 'standard')).toBe('hello')
  expect(() => convertBase64('aGVs!G8=', 'decode', 'standard')).toThrow('无效字符')
  expect(() => convertBase64('abcde', 'decode', 'standard')).toThrow('长度')
  expect(() => convertBase64('/w==', 'decode', 'standard')).toThrow('UTF-8')
})
