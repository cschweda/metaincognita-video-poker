import { describe, expect, it } from 'vitest'
import { winTier } from '../app/utils/winTier'

describe('winTier', () => {
  it.each([
    [0, null, 'loss'], [5, 'Jacks or Better', 'push'], [10, 'Two Pair', 'small'], [25, 'Four of a Kind', 'small'],
    [30, 'Flush', 'medium'], [45, 'Full House', 'medium'], [125, 'Four of a Kind', 'big'], [125, 'Wild Royal Flush', 'big'],
    [2000, 'Four Aces + 2-4', 'big'], [4000, 'Royal Flush', 'royal'], [4000, 'Natural Royal Flush', 'royal']
  ])('%i for %s is %s', (payout, name, tier) => {
    expect(winTier(payout, 5, name)).toBe(tier)
  })
})
