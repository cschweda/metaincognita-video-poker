// The skins' music: short phrases for the deal and the draw, and a climbing
// count-up for a win. Which phrase plays depends on the phase and the payout only.
import type { Note } from '~/utils/casinoAudio'
import type { WinTier } from '~/utils/winTier'
import type { Tune } from './types'

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12)

/** How long the win music climbs, in seconds. */
const SECONDS: Record<WinTier, number> = { loss: 0, push: 0, small: 0.9, medium: 2, big: 4.5, royal: 9 }

export function phrase(tune: Tune, part: 'deal' | 'draw'): Note[] {
  const notes: Note[] = []
  tune[part].forEach((n, i) => {
    const at = i * tune.step
    if (n !== null) notes.push({ freq: hz(tune.root + n), at, dur: tune.step * 1.6, vol: 0.045, type: tune.lead })
    if (i % 4 === 0) notes.push({ freq: hz(tune.root - 24 + (i % 8 === 0 ? 0 : 7)), at, dur: tune.step * 3, vol: 0.09, type: 'triangle' })
  })
  return notes
}

export function winMusic(tune: Tune, tier: WinTier): Note[] {
  const steps = Math.floor(SECONDS[tier] / tune.step)
  if (steps === 0) return []
  const notes: Note[] = []
  for (let i = 0; i < steps; i++) {
    const lift = Math.min(12, Math.floor(i / tune.win.length) * 2)
    const n = tune.root + lift + tune.win[i % tune.win.length]!
    const at = i * tune.step
    notes.push({ freq: hz(n), at, dur: tune.step * 1.7, vol: 0.065, type: tune.lead })
    if (i % 2 === 0) notes.push({ freq: hz(n - 24), at, dur: tune.step * 2, vol: 0.08, type: 'triangle' })
  }
  for (const n of [0, 4, 7, 12]) notes.push({ freq: hz(tune.root + n), at: steps * tune.step, dur: 1.2, vol: 0.06, type: 'sine' })
  return notes
}
