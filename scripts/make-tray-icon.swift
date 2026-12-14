import AppKit

let size = 40
let bitmap = NSBitmapImageRep(
    bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size,
    bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
    isPlanar: false, colorSpaceName: .deviceRGB,
    bytesPerRow: 0, bitsPerPixel: 0
)!
bitmap.size = NSSize(width: 20, height: 20)

NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
NSColor.black.setStroke()

func stroke(_ points: [NSPoint]) {
    let path = NSBezierPath()
    path.lineWidth = 3.2
    path.lineCapStyle = .round
    path.lineJoinStyle = .round
    path.move(to: points[0])
    for point in points.dropFirst() { path.line(to: point) }
    path.stroke()
}

stroke([NSPoint(x: 15, y: 34), NSPoint(x: 10, y: 34), NSPoint(x: 10, y: 24), NSPoint(x: 6, y: 20), NSPoint(x: 10, y: 16), NSPoint(x: 10, y: 6), NSPoint(x: 15, y: 6)])
stroke([NSPoint(x: 25, y: 34), NSPoint(x: 30, y: 34), NSPoint(x: 30, y: 24), NSPoint(x: 34, y: 20), NSPoint(x: 30, y: 16), NSPoint(x: 30, y: 6), NSPoint(x: 25, y: 6)])

NSGraphicsContext.restoreGraphicsState()
let data = bitmap.representation(using: .png, properties: [:])!
try data.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
