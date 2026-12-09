export type RGB = { r: number; g: number; b: number }
export type HSL = { h: number; s: number; l: number }
const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value)))

export function parseHex(input: string): RGB | null {
  const value = input.trim().replace(/^#/, '')
  if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) return null
  const full = value.length === 3 ? [...value].map(char => char + char).join('') : value
  return { r: parseInt(full.slice(0, 2), 16), g: parseInt(full.slice(2, 4), 16), b: parseInt(full.slice(4, 6), 16) }
}
export function toHex({ r, g, b }: RGB): string { return `#${[r, g, b].map(value => byte(value).toString(16).padStart(2, '0')).join('').toUpperCase()}` }
export function rgbToHsl({ r, g, b }: RGB): HSL {
  const [red, green, blue] = [r, g, b].map(value => byte(value) / 255)
  const max = Math.max(red, green, blue), min = Math.min(red, green, blue)
  const delta = max - min
  const l = (max + min) / 2
  if (!delta) return { h: 0, s: 0, l: Math.round(l * 100) }
  const s = delta / (1 - Math.abs(2 * l - 1))
  let h = max === red ? ((green - blue) / delta) % 6 : max === green ? (blue - red) / delta + 2 : (red - green) / delta + 4
  h = (h * 60 + 360) % 360
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) }
}
export function hslToRgb({ h, s, l }: HSL): RGB {
  const hue = ((h % 360) + 360) % 360
  const saturation = Math.max(0, Math.min(100, s)) / 100
  const lightness = Math.max(0, Math.min(100, l)) / 100
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  const x = chroma * (1 - Math.abs((hue / 60) % 2 - 1))
  const m = lightness - chroma / 2
  const [red, green, blue] = hue < 60 ? [chroma, x, 0] : hue < 120 ? [x, chroma, 0] : hue < 180 ? [0, chroma, x] : hue < 240 ? [0, x, chroma] : hue < 300 ? [x, 0, chroma] : [chroma, 0, x]
  return { r: byte((red + m) * 255), g: byte((green + m) * 255), b: byte((blue + m) * 255) }
}
function luminance({ r, g, b }: RGB): number {
  const [red, green, blue] = [r, g, b].map(value => { const channel = byte(value) / 255; return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4 })
  return red * 0.2126 + green * 0.7152 + blue * 0.0722
}
export function contrastRatio(first: RGB, second: RGB): number {
  const a = luminance(first), b = luminance(second)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
