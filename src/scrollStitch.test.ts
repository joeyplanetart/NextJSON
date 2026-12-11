import { expect, test } from 'bun:test'
import { findScrollOverlap, type ScrollFrame } from './scrollStitch'

function frame(offset: number): ScrollFrame {
  const width = 100, height = 300
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const index = (y * width + x) * 4
    const seed = ((offset + y) * 2654435761 + x * 2246822519) >>> 0
    data[index] = seed & 255
    data[index + 1] = (seed >>> 8) & 255
    data[index + 2] = (seed >>> 16) & 255
    data[index + 3] = 255
  }
  return { width, height, data }
}

test('finds the shared area after scrolling without repeating pixels', () => {
  expect(findScrollOverlap(frame(0), frame(180))).toEqual({ kind: 'match', overlap: 120, score: 0 })
})

test('rejects unchanged frames and skips that would leave a gap', () => {
  expect(findScrollOverlap(frame(0), frame(0))).toEqual({ kind: 'duplicate' })
  expect(findScrollOverlap(frame(0), frame(500))).toEqual({ kind: 'none' })
})

test('matches mostly white pages with rows of text', () => {
  function pageFrame(offset: number): ScrollFrame {
    const width = 200, height = 400
    const data = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const pageY = y + offset
      const line = Math.floor(pageY / 33)
      const text = pageY % 33 < 9 && x > 10 && x < 30 + line * 37 % 150 && (x + line * 7) % 13 < 10
      const color = text ? 30 : 246
      const index = (y * width + x) * 4
      data[index] = color; data[index + 1] = color; data[index + 2] = color; data[index + 3] = 255
    }
    return { width, height, data }
  }
  expect(findScrollOverlap(pageFrame(0), pageFrame(210))).toEqual({ kind: 'match', overlap: 190, score: 0 })
})
