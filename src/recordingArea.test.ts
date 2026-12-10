import { expect, test } from 'bun:test'
import { cropPixels } from './recordingArea'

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
