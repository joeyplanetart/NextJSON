export type Base64Direction = 'encode' | 'decode'
export type Base64Variant = 'standard' | 'url-safe'

const MAX_INPUT_LENGTH = 2 * 1024 * 1024

function encodeBytes(bytes: Uint8Array): string {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
  }
  return btoa(binary)
}

function decodeBytes(input: string, variant: Base64Variant): Uint8Array {
  const compact = input.replace(/\s/g, '')
  if (!compact) return new Uint8Array()
  const alphabet = variant === 'url-safe' ? /^[A-Za-z0-9_-]*={0,2}$/ : /^[A-Za-z0-9+/]*={0,2}$/
  if (!alphabet.test(compact)) throw new Error('Base64 包含无效字符，请检查输入和所选格式。')
  const unpadded = compact.replace(/=+$/, '')
  if (unpadded.length % 4 === 1 || (compact.includes('=') && compact.length % 4 !== 0)) {
    throw new Error('Base64 长度或填充符不正确。')
  }
  const normalized = unpadded.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='))
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0))
  if (encodeBytes(bytes).replace(/=+$/, '') !== normalized) throw new Error('Base64 内容无效，请检查末尾字符。')
  return bytes
}

export function convertBase64(input: string, direction: Base64Direction, variant: Base64Variant): string {
  if (input.length > MAX_INPUT_LENGTH) throw new Error('输入不能超过 2 MB 字符。')
  if (direction === 'encode') {
    const encoded = encodeBytes(new TextEncoder().encode(input))
    return variant === 'url-safe' ? encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : encoded
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(decodeBytes(input, variant)) }
  catch (error) {
    if (error instanceof TypeError) throw new Error('解码后的内容不是有效的 UTF-8 文本。')
    throw error
  }
}
