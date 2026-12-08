const { test, expect } = require('bun:test')
const { jpegOrientation, stripPngExif, transforms } = require('./imageOrientation.cjs')

function jpegWithOrientation(value, little = false) {
  const tiff = Buffer.alloc(26)
  tiff.write(little ? 'II' : 'MM', 0, 'ascii')
  const write16 = (number, offset) => little ? tiff.writeUInt16LE(number, offset) : tiff.writeUInt16BE(number, offset)
  const write32 = (number, offset) => little ? tiff.writeUInt32LE(number, offset) : tiff.writeUInt32BE(number, offset)
  write16(42, 2); write32(8, 4); write16(1, 8)
  write16(0x0112, 10); write16(3, 12); write32(1, 14); write16(value, 18)
  const segment = Buffer.concat([Buffer.from('Exif\0\0'), tiff])
  const header = Buffer.alloc(4)
  header[0] = 0xff; header[1] = 0xe1; header.writeUInt16BE(segment.length + 2, 2)
  return Buffer.concat([Buffer.from([0xff, 0xd8]), header, segment, Buffer.from([0xff, 0xd9])])
}

test('reads EXIF orientation from both TIFF byte orders', () => {
  expect(jpegOrientation(jpegWithOrientation(6))).toBe(6)
  expect(jpegOrientation(jpegWithOrientation(8, true))).toBe(8)
  expect(jpegOrientation(jpegWithOrientation(9))).toBe(1)
  expect(jpegOrientation(Buffer.from([0xff, 0xd8, 0xff]))).toBe(1)
  expect(transforms[6]).toEqual(['-r', '90'])
})

test('removes PNG EXIF metadata so the pasted image is not rotated again', () => {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const chunk = type => Buffer.concat([Buffer.alloc(4), Buffer.from(type), Buffer.alloc(4)])
  const original = Buffer.concat([signature, chunk('IHDR'), chunk('eXIf'), chunk('IEND')])
  expect(stripPngExif(original)).toEqual(Buffer.concat([signature, chunk('IHDR'), chunk('IEND')]))
})
