/** Single source of truth for the 8-second landing sequence (seconds). */
export const T = {
  reverseEnd: 2.7, // truck reverses into place
  liftStart: 3.2, // stops, then raises the bed
  liftEnd: 5.4,
  pourStart: 4.3, // sand starts sliding before the bed is fully up
  pourEnd: 7.2,
  end: 8.0, // scene settles
} as const

export type Phase = 'idle' | 'reverse' | 'stop' | 'lift' | 'pour' | 'settle' | 'done'

export function phaseAt(t: number): Phase {
  if (t < 0) return 'idle'
  if (t < T.reverseEnd) return 'reverse'
  if (t < T.liftStart) return 'stop'
  if (t < T.pourStart) return 'lift'
  if (t < T.pourEnd) return 'pour'
  if (t < T.end) return 'settle'
  return 'done'
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const easeOutCubic = (v: number) => 1 - (1 - clamp01(v)) ** 3
export const easeInOutCubic = (v: number) => {
  const x = clamp01(v)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
