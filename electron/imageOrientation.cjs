function jpegOrientation(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1
  let offset = 2
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1]
    if (marker === 0xda || marker === 0xd9) break
    const length = bytes.readUInt16BE(offset + 2)
    if (length < 2 || offset + 2 + length > bytes.length) break
    if (marker === 0xe1 && bytes.toString('ascii', offset + 4, offset + 10) === 'Exif\0\0') {
      const tiff = offset + 10
      const end = offset + 2 + length
      if (tiff + 8 > end) break
      const byteOrder = bytes.toString('ascii', tiff, tiff + 2)
      if (byteOrder !== 'II' && byteOrder !== 'MM') break
      const little = byteOrder === 'II'
      const read16 = at => little ? bytes.readUInt16LE(at) : bytes.readUInt16BE(at)
      const read32 = at => little ? bytes.readUInt32LE(at) : bytes.readUInt32BE(at)
      if (read16(tiff + 2) !== 42) break
      const directory = tiff + read32(tiff + 4)
      if (directory + 2 > end) break
      const count = read16(directory)
      for (let index = 0; index < count; index++) {
        const entry = directory + 2 + index * 12
        if (entry + 12 > end) break
        if (read16(entry) === 0x0112 && read16(entry + 2) === 3 && read32(entry + 4) === 1) {
          const orientation = read16(entry + 8)
          return orientation >= 1 && orientation <= 8 ? orientation : 1
        }
      }
    }
    offset += 2 + length
  }
  return 1
}

const transforms = {
  2: ['-f', 'horizontal'],
  3: ['-r', '180'],
  4: ['-f', 'vertical'],
  5: ['-f', 'horizontal', '-r', '270'],
  6: ['-r', '90'],
  7: ['-f', 'horizontal', '-r', '90'],
  8: ['-r', '270'],
}

function stripPngExif(bytes) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  if (bytes.length < 8 || !bytes.subarray(0, 8).equals(signature)) return bytes
  const chunks = [bytes.subarray(0, 8)]
  let offset = 8
  while (offset + 12 <= bytes.length) {
    const size = bytes.readUInt32BE(offset)
    const end = offset + 12 + size
    if (end > bytes.length) return bytes
    if (bytes.toString('ascii', offset + 4, offset + 8) !== 'eXIf') chunks.push(bytes.subarray(offset, end))
    offset = end
  }
  return offset === bytes.length ? Buffer.concat(chunks) : bytes
}

module.exports = { jpegOrientation, stripPngExif, transforms }
