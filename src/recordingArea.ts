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

export async function croppedStream(displayStream: MediaStream, area: Area) {
  const video = document.createElement('video')
  video.srcObject = displayStream
  video.muted = true
  video.playsInline = true
  await video.play()
  const rect = cropPixels(area, video.videoWidth, video.videoHeight)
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
