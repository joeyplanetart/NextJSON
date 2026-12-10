export type UrlCodecMode = 'component' | 'url' | 'form'
export type UrlCodecDirection = 'encode' | 'decode'

export function convertUrlText(input: string, direction: UrlCodecDirection, mode: UrlCodecMode): string {
  if (direction === 'encode') {
    if (mode === 'url') return encodeURI(input)
    const encoded = encodeURIComponent(input)
    return mode === 'form' ? encoded.replace(/%20/g, '+') : encoded
  }
  if (mode === 'url') return decodeURI(input)
  return decodeURIComponent(mode === 'form' ? input.replace(/\+/g, ' ') : input)
}

export function explainUrlError(error: unknown): string {
  if (error instanceof URIError) return '输入包含不完整的 % 转义或无效 UTF-8，请检查原文。'
  return error instanceof Error ? error.message : '转换失败，请检查输入。'
}
