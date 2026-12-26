/** How big a result is, for the show around the machine. Never used to pay. */
export type WinTier = 'loss' | 'push' | 'small' | 'medium' | 'big' | 'royal'

/** By what the hand paid for each coin bet; only a royal without wild cards is a royal. */
export function winTier(payout: number, bet: number, handName: string | null): WinTier {
  if (payout < bet || payout <= 0) return 'loss'
  if (handName === 'Royal Flush' || handName === 'Natural Royal Flush') return 'royal'
  const times = payout / bet
  if (times >= 25) return 'big'
  if (times >= 6) return 'medium'
  return times > 1 ? 'small' : 'push'
}
