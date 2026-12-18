import { describe, it, expect } from 'vitest'
import { optimalHoldDescription, optimalHoldReason } from '../app/utils/optimalPlayText'
import { cards, hold } from './helpers/nuxtGlobals'
import { PAY_TABLES } from '../app/utils/payTables'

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

  it('with a pay table, ranks outcomes by what they add to the EV: a royal draw names the royal', () => {
    // Four to a royal (K-Q-J-T suited) on 9/6: the 2.1% royal is 17 of the 18.6 EV
    const best = hold([0, 1, 2, 3], 18.617, cards('Ts Js Qs Ks'), {
      'Nothing': 24 / 47, 'Jacks or Better': 9 / 47, 'Flush': 7 / 47, 'Straight': 5 / 47,
      'Straight Flush': 1 / 47, 'Royal Flush': 1 / 47
    })
    const second = hold([0, 1, 2, 3, 4], 6, cards('Ts Js Qs Ks 4s'))
    const text = optimalHoldReason(best, [best, second], PAY_TABLES['job-9-6'], 5)
    expect(text).toMatch(/^2\.1% chance of Royal Flush, 2\.1% chance of Straight Flush, 14\.9% chance of Flush\./)
    expect(text).toContain('Total win probability: 48.9%.')
    // Without a pay table the order falls back to probability
    expect(optimalHoldReason(best, [best, second])).toMatch(/^19\.1% chance of Jacks or Better/)
  })

  it('keeps a second decimal for outcomes under 1%', () => {
    const best = hold([0, 1, 2], 1.4, cards('Js Qs Ks'), { 'Nothing': 0.7, 'Jacks or Better': 0.2991, 'Royal Flush': 0.000925 })
    expect(optimalHoldReason(best, [best], PAY_TABLES['job-9-6'], 5)).toContain('0.09% chance of Royal Flush')
  })

  it('does not claim a draw risks a pat hand when discarding is worth exactly the same', () => {
    const dealt = cards('7s 7h 7d 7c As')
    const pat = hold([0, 1, 2, 3, 4], 25, dealt, { 'Four of a Kind': 1 })
    const drawOne = hold([0, 1, 2, 3], 25, dealt, { 'Four of a Kind': 1 })
    expect(optimalHoldReason(pat, [pat, drawOne])).toBe('Already a made hand — a draw cannot improve it.')
  })

  it('calls a near-tie marginal', () => {
    const best = hold([0], 0.5, cards('As'), { 'Jacks or Better': 0.3, 'Nothing': 0.7 })
    const text = optimalHoldReason(best, [best, hold([1], 0.4995, cards('Kh'))])
    expect(text).toContain('Very close to the next-best option')
  })
})
