/**
 * Standard deviation of one hand's payout under optimal play, in bets.
 * Computed exactly over every deal and draw at max coins.
 */
export const HAND_STD_DEV: Record<string, number> = {
  'job-9-6': 4.42,
  'bonus-8-5': 4.57,
  'double-bonus-10-7': 5.32,
  'bonus-deluxe-8-6': 5.65,
  'ddb-9-6': 6.48,
  'deuces-wild-full': 5.08
}

/**
 * One standard deviation of the measured return, in percentage points, after
 * `hands` hands. The other Jacks or Better tables sit within 0.1 of 9/6.
 */
export function returnStdError(payTableId: string, hands: number): number {
  if (hands <= 0) return 0
  return (HAND_STD_DEV[payTableId] ?? HAND_STD_DEV['job-9-6']!) / Math.sqrt(hands) * 100
}
