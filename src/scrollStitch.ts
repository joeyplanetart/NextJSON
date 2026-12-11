export type ScrollFrame = { width: number; height: number; data: Uint8ClampedArray }
export type OverlapResult = { kind: 'match'; overlap: number; score: number } | { kind: 'duplicate' } | { kind: 'none' }

function distance(a: ScrollFrame, b: ScrollFrame, overlap: number) {
  let total = 0
  let samples = 0
  const top = a.height - overlap
  for (let row = 2; row <= 34; row++) {
    const offset = Math.floor((overlap - 1) * row / 36)
    for (let col = 1; col <= 48; col++) {
      const x = Math.floor((a.width - 1) * col / 49)
      const i = ((top + offset) * a.width + x) * 4
      const j = (offset * b.width + x) * 4
      total += Math.abs(a.data[i] - b.data[j]) + Math.abs(a.data[i + 1] - b.data[j + 1]) + Math.abs(a.data[i + 2] - b.data[j + 2])
      samples += 3
    }
  }
  return total / samples
}

export function findScrollOverlap(previous: ScrollFrame, next: ScrollFrame): OverlapResult {
  if (previous.width !== next.width || previous.height !== next.height || previous.width < 80 || previous.height < 120) return { kind: 'none' }
  if (distance(previous, next, previous.height) < 2) return { kind: 'duplicate' }
  const min = Math.ceil(previous.height * .12)
  const max = Math.floor(previous.height * .88)
  const step = Math.max(2, Math.floor(previous.height / 250))
  let best = { overlap: 0, score: Infinity }
  const scores: { overlap: number; score: number }[] = []
  for (let overlap = min; overlap <= max; overlap += step) {
    const candidate = { overlap, score: distance(previous, next, overlap) }
    scores.push(candidate)
    if (candidate.score < best.score) best = candidate
  }
  for (let overlap = Math.max(min, best.overlap - step); overlap <= Math.min(max, best.overlap + step); overlap++) {
    const candidate = { overlap, score: distance(previous, next, overlap) }
    scores.push(candidate)
    if (candidate.score < best.score) best = candidate
  }
  const runnerUp = scores.filter(item => Math.abs(item.overlap - best.overlap) > Math.max(8, step * 2)).reduce((score, item) => Math.min(score, item.score), Infinity)
  if (best.score > 23 || runnerUp - best.score < 1.5) return { kind: 'none' }
  return { kind: 'match', overlap: best.overlap, score: best.score }
}
