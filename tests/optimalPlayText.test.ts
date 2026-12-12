import { describe, it, expect } from 'vitest'
import { optimalHoldDescription, optimalHoldReason } from '../app/utils/optimalPlayText'
import { cards, hold } from './helpers/nuxtGlobals'

describe('optimal play copy', () => {
  it('is empty until an analysis exists', () => {
    expect(optimalHoldDescription(null, false)).toBe('')
    expect(optimalHoldReason(null, [])).toBe('')
  })

  it('describes the hold in words', () => {
    const dealt = cards('7d 7c Ks 4h 9s')
    expect(optimalHoldDescription(hold([0, 1], 0.82, dealt), false)).toBe('Hold the pair of Sevens')
  })

  it('calls a pat hand a made hand', () => {
    const pat = hold([0, 1, 2, 3, 4], 6, cards('2h 5h 9h Jh Kh'), { Flush: 1 })
    expect(optimalHoldReason(pat, [pat])).toBe('Already a made hand — any draw risks losing it.')
  })

  it('says so when no draw can win', () => {
    const dead = hold([], 0, [], { Nothing: 1 })
    expect(optimalHoldReason(dead, [dead])).toBe('No realistic winning draws — minimize losses.')
  })

  it('lists the top three outcomes, the total win chance and the gap to the runner-up', () => {
    const best = hold([0, 1], 0.8237, cards('7d 7c'), {
      'Nothing': 0.713, 'Two Pair': 0.16, 'Three of a Kind': 0.114, 'Full House': 0.0102, 'Four of a Kind': 0.0028
    })
    const second = hold([0, 1, 2], 0.6, cards('7d 7c Ks'))
    const text = optimalHoldReason(best, [best, second])
    expect(text).toContain('16.0% chance of Two Pair, 11.4% chance of Three of a Kind, 1.0% chance of Full House')
    expect(text).not.toContain('Four of a Kind')
    expect(text).toContain('Total win probability: 28.7%.')
    expect(text).toContain('Next best option is 27.2% worse in EV.')
  })

  it('calls a near-tie marginal', () => {
    const best = hold([0], 0.5, cards('As'), { 'Jacks or Better': 0.3, 'Nothing': 0.7 })
    const text = optimalHoldReason(best, [best, hold([1], 0.4995, cards('Kh'))])
    expect(text).toContain('Very close to the next-best option')
  })
})
