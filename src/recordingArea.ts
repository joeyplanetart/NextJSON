export type Area = { x: number; y: number; width: number; height: number }

export function cropPixels(area: Area, width: number, height: number) {
  if (![area.x, area.y, area.width, area.height, width, height].every(Number.isFinite) || width < 2 || height < 2 || area.x < 0 || area.y < 0 || area.width <= 0 || area.height <= 0 || area.x + area.width > 1.001 || area.y + area.height > 1.001) throw new Error('录制区域无效，请重新框选')
  const x = Math.floor(area.x * width)
  const y = Math.floor(area.y * height)
  const sourceWidth = Math.min(width - x, Math.ceil(area.width * width))
  const sourceHeight = Math.min(height - y, Math.ceil(area.height * height))
  if (sourceWidth < 16 || sourceHeight < 16) throw new Error('录制区域太小，请重新框选')
  return { x, y, width: sourceWidth, height: sourceHeight, outputWidth: Math.max(2, Math.floor(sourceWidth / 2) * 2), outputHeight: Math.max(2, Math.floor(sourceHeight / 2) * 2) }
}

// The desktop capture can add padding around a display on macOS. Find the
// distinctive long outline edge in the actual video frame before cropping.
export function cropInsideOutline(pixels: Uint8ClampedArray, frameWidth: number, frameHeight: number, expected: ReturnType<typeof cropPixels>) {
  const minimumRun = Math.max(40, Math.floor(expected.width * .35))
  const maxDashGap = 28
  const lines: { y: number; left: number; right: number; length: number; density: number }[] = []
  for (let y = 0; y < frameHeight; y++) {
    let start = -1
    let lastRed = -1
    let redCount = 0
    let best = { left: 0, right: 0, length: 0, density: 0 }
    for (let x = 0; x <= frameWidth; x++) {
      const index = (y * frameWidth + x) * 4
      const red = x < frameWidth && pixels[index] >= 220 && pixels[index + 1] >= 65 && pixels[index + 1] <= 145 && pixels[index + 2] >= 70 && pixels[index + 2] <= 165 && pixels[index] - pixels[index + 1] >= 100
      if (red) {
        if (start < 0) start = x
        lastRed = x
        redCount++
      }
      if (start >= 0 && (x === frameWidth || (!red && x - lastRed > maxDashGap))) {
        const length = lastRed - start + 1
        const density = redCount / length
        if (length > best.length && density >= .28) best = { left: start, right: lastRed + 1, length, density }
        start = -1
        lastRed = -1
        redCount = 0
      }
    }
    if (best.length >= minimumRun) lines.push({ y, ...best })
  }
  const verticalSamples = 24
  const top = lines.filter(line => Math.abs(line.y - expected.y) <= Math.max(160, frameHeight * .12))
    .sort((a, b) => Math.abs(a.y - expected.y) - Math.abs(b.y - expected.y) || b.length - a.length)
    .find(line => {
      let verticalHits = 0
      for (let sample = 1; sample <= verticalSamples; sample++) {
        const y = Math.min(frameHeight - 1, line.y + Math.round(expected.height * sample / (verticalSamples + 1)))
        for (let x = Math.max(0, line.left - maxDashGap); x <= Math.min(frameWidth - 1, line.left + 4); x++) {
          const index = (y * frameWidth + x) * 4
          if (pixels[index] >= 220 && pixels[index + 1] >= 65 && pixels[index + 1] <= 145 && pixels[index + 2] >= 70 && pixels[index + 2] <= 165) { verticalHits++; break }
        }
      }
      return verticalHits >= verticalSamples / 3
    })
  if (!top) return null
  const bottom = lines.filter(line => line.y > top.y + expected.height * .5 && Math.abs(line.left - top.left) < maxDashGap && Math.abs(line.right - top.right) < maxDashGap)
    .sort((a, b) => Math.abs(a.y - (top.y + expected.height)) - Math.abs(b.y - (top.y + expected.height)))[0]
  const inset = top.density < .75 ? 16 : 6
  const x = top.left + inset
  const y = top.y + inset
  const width = top.right - top.left - inset * 2
  const height = Math.min(frameHeight - y, (bottom?.y ?? (top.y + expected.height)) - top.y - inset * 2)
  if (width < 16 || height < 16) return null
  return { x, y, width, height, outputWidth: Math.max(2, Math.floor(width / 2) * 2), outputHeight: Math.max(2, Math.floor(height / 2) * 2) }
}

export async function croppedStream(displayStream: MediaStream, area: Area) {
  const video = document.createElement('video')
  video.srcObject = displayStream
  video.muted = true
  video.playsInline = true
  await video.play()
  const expected = cropPixels(area, video.videoWidth, video.videoHeight)
  const probe = document.createElement('canvas')
  probe.width = video.videoWidth
  probe.height = video.videoHeight
  const probeContext = probe.getContext('2d', { willReadFrequently: true })
  let rect = expected
  if (probeContext) {
    try {
      const locate = () => {
        probeContext.drawImage(video, 0, 0)
        return cropInsideOutline(probeContext.getImageData(0, 0, probe.width, probe.height).data, probe.width, probe.height, expected)
      }
      let detected = locate()
      if (!detected) {
        await new Promise<void>(resolve => {
          const timeout = window.setTimeout(resolve, 120)
          video.requestVideoFrameCallback(() => { window.clearTimeout(timeout); resolve() })
        })
        detected = locate()
      }
      rect = detected || expected
    } catch {
      rect = expected
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = rect.outputWidth
  canvas.height = rect.outputHeight
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('无法创建区域录制画布')
  let frame = 0
  let running = true
  const draw = () => {
    if (!running) return
    context.drawImage(video, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height)
    frame = requestAnimationFrame(draw)
  }
  draw()
  return {
    stream: canvas.captureStream(30),
    cleanup: () => { running = false; cancelAnimationFrame(frame); video.pause(); video.srcObject = null },
  }
}
