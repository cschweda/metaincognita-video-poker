/** The money a session starts with, in coins: twenty bets. */
export const BUY_IN = 100

/** What you can set out to leave with, in coins. The middle one is the default. */
export const GOALS = [125, 150, 200] as const
export const DEFAULT_GOAL = 150

/**
 * Of 100 people who play every hand right, how many reach each goal before the
 * money runs out. Simulated: 60,000 sessions a table, on the results of 1.5
 * million hands played by the strategy tables. Good to about a point.
 */
export const GOAL_ODDS: Record<string, readonly [number, number, number]> = {
  'job-9-6': [64, 51, 38],
  'job-8-6': [62, 48, 34],
  'job-8-5': [59, 45, 31],
  'job-7-5': [56, 41, 28],
  'job-6-5': [53, 38, 25],
  'bonus-8-5': [59, 45, 32],
  'double-bonus-10-7': [51, 38, 27],
  'bonus-deluxe-8-6': [39, 26, 20],
  'ddb-9-6': [41, 28, 21],
  'deuces-wild-full': [62, 49, 34]
}

export function goalOdds(payTableId: string, goal: number): number | null {
  const i = (GOALS as readonly number[]).indexOf(goal)
  return GOAL_ODDS[payTableId]?.[i] ?? null
}
