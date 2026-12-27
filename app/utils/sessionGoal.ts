import type { FeatureId } from './multipliers'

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

/** The same, betting on an extra every hand. 60,000 sessions each, on 1.5 million hands played by exact math. */
export const HEAD_START_ODDS: Record<string, readonly [number, number, number]> = {
  'job-9-6': [46, 36, 26],
  'job-8-6': [46, 35, 24],
  'job-8-5': [45, 35, 24],
  'job-7-5': [44, 33, 22],
  'job-6-5': [42, 31, 21],
  'bonus-8-5': [45, 34, 24],
  'double-bonus-10-7': [38, 29, 20],
  'bonus-deluxe-8-6': [34, 25, 16],
  'ddb-9-6': [34, 26, 17],
  'deuces-wild-full': [48, 38, 27]
}
export const LUCKY_DIP_ODDS: Record<string, readonly [number, number, number]> = {
  'job-9-6': [53, 43, 30],
  'job-8-6': [52, 42, 30],
  'job-8-5': [52, 41, 29],
  'job-7-5': [52, 40, 27],
  'job-6-5': [51, 38, 26],
  'bonus-8-5': [52, 40, 28],
  'double-bonus-10-7': [43, 34, 24],
  'bonus-deluxe-8-6': [40, 29, 19],
  'ddb-9-6': [40, 29, 19],
  'deuces-wild-full': [51, 40, 29]
}

export function goalOdds(payTableId: string, goal: number, feature: FeatureId = 'none'): number | null {
  const table = feature === 'head-start' ? HEAD_START_ODDS : feature === 'lucky-dip' ? LUCKY_DIP_ODDS : GOAL_ODDS
  const i = (GOALS as readonly number[]).indexOf(goal)
  return table[payTableId]?.[i] ?? null
}
