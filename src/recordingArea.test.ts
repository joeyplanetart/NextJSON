import { expect, test } from 'bun:test'
import { cropInsideOutline, cropPixels } from './recordingArea'

test('maps a normalized selection onto a high DPI screen stream', () => {
  expect(cropPixels({ x: .25, y: .1, width: .5, height: .8 }, 3840, 2160)).toEqual({ x: 960, y: 216, width: 1920, height: 1728, outputWidth: 1920, outputHeight: 1728 })
})

test('clamps fractional edges and rejects invalid selections', () => {
  const rect = cropPixels({ x: .8, y: .8, width: .2, height: .2 }, 1921, 1081)
  expect(rect.x + rect.width).toBeLessThanOrEqual(1921)
  expect(rect.y + rect.height).toBeLessThanOrEqual(1081)
  expect(rect.outputWidth % 2).toBe(0)
  expect(() => cropPixels({ x: .99, y: 0, width: .1, height: .5 }, 1000, 1000)).toThrow('无效')
})

test('crops inside a captured outline even when the screen frame is padded', () => {
  const width = 400
  const height = 300
  const pixels = new Uint8ClampedArray(width * height * 4)
  const mark = (x: number, y: number) => {
    const index = (y * width + x) * 4
    pixels.set([255, 93, 104, 255], index)
  }
  for (let y = 70; y <= 220; y++) for (let x = 50; x <= 250; x++) {
    if (y <= 72 || y >= 218 || x <= 52 || x >= 248) mark(x, y)
  }
  const expected = cropPixels({ x: .05, y: .07, width: .5, height: .5 }, width, height)
  expect(cropInsideOutline(pixels, width, height, expected)).toEqual({ x: 56, y: 76, width: 189, height: 138, outputWidth: 188, outputHeight: 138 })
})

test('finds a dashed outline and keeps its red pixels out of the video crop', () => {
  const width = 400
  const height = 300
  const pixels = new Uint8ClampedArray(width * height * 4)
  const mark = (x: number, y: number) => pixels.set([255, 93, 104, 255], (y * width + x) * 4)
  for (let y = 70; y <= 220; y++) for (let x = 50; x <= 250; x++) {
    if (((y <= 72 || y >= 218) && (x - 50) % 16 < 8) || ((x <= 52 || x >= 248) && (y - 70) % 16 < 8)) mark(x, y)
  }
  const expected = cropPixels({ x: .05, y: .07, width: .5, height: .5 }, width, height)
  const rect = cropInsideOutline(pixels, width, height, expected)
  expect(rect).not.toBeNull()
  expect(rect!.x).toBeGreaterThan(52)
  expect(rect!.y).toBeGreaterThan(72)
  expect(rect!.x + rect!.width).toBeLessThan(248)
  expect(rect!.y + rect!.height).toBeLessThan(218)
})

test('leaves the geometric crop in use when no outline is captured', () => {
  const expected = cropPixels({ x: .1, y: .1, width: .5, height: .5 }, 400, 300)
  expect(cropInsideOutline(new Uint8ClampedArray(400 * 300 * 4), 400, 300, expected)).toBeNull()
})
