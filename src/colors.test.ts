import { expect, test } from 'bun:test'
import { contrastRatio, hslToRgb, parseHex, rgbToHsl, toHex } from './colors'

test('parses short and long hex colors and rejects malformed input', () => {
  expect(parseHex('#f80')).toEqual({ r: 255, g: 136, b: 0 })
  expect(toHex({ r: 255, g: 136, b: 0 })).toBe('#FF8800')
  expect(parseHex('#12xx99')).toBeNull()
})

test('converts representative RGB and HSL colors', () => {
  expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, l: 50 })
  expect(hslToRgb({ h: 240, s: 100, l: 50 })).toEqual({ r: 0, g: 0, b: 255 })
})

test('calculates readable contrast ratios', () => {
  expect(contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(21)
  expect(contrastRatio({ r: 100, g: 100, b: 100 }, { r: 100, g: 100, b: 100 })).toBe(1)
})
