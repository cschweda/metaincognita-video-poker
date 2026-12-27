// Two ways to pay extra for a multiplier. Our own design, after the kind of
// machine casinos added in 2026: the makers don't publish their odds, so these
// are not theirs. Here every chance is in the open and the return is exact.
import type { RandInt } from './cards'
import { PAY_TABLES } from './payTables'

export type FeatureId = 'none' | 'head-start' | 'lucky-dip'

export interface Feature {
  id: FeatureId
  name: string
  /** The whole bet, in regular bets */
  cost: number
  how: string
  /** [multiplier, tickets in the bag] */
  bag: readonly (readonly [number, number])[]
}

export const FEATURES: Record<FeatureId, Feature> = {
  'none': { id: 'none', name: 'Regular', cost: 1, how: 'No extras. The cheapest way to play.', bag: [[1, 1]] },
  'head-start': {
    id: 'head-start',
    name: 'Head Start',
    cost: 2,
    how: 'Dealt a winner? It gets ×2 to ×100 before you draw.',
    bag: [[2, 662], [3, 222], [5, 80], [10, 25], [20, 8], [50, 2], [100, 1]]
  },
  'lucky-dip': {
    id: 'lucky-dip',
    name: 'Lucky Dip',
    cost: 3,
    how: 'Every winning hand pays ×2 to ×10.',
    bag: [[2, 55], [3, 25], [4, 10], [5, 5], [8, 3], [10, 2]]
  }
}
export const FEATURE_LIST = Object.values(FEATURES)

export const tickets = (f: Feature): number => f.bag.reduce((n, [, count]) => n + count, 0)
export const averageMultiplier = (f: Feature): number => f.bag.reduce((n, [m, count]) => n + m * count, 0) / tickets(f)

/** One ticket from the bag. */
export function drawMultiplier(f: Feature, randInt: RandInt): number {
  let n = randInt(tickets(f))
  for (const [m, count] of f.bag) {
    if (n < count) return m
    n -= count
  }
  throw new Error('ticket out of range')
}

/**
 * How much of a machine's return comes from hands dealt as winners, played
 * right: [the whole return, that part of it], per coin bet. Summed over all
 * 2,598,960 deals; tests/multipliersExact.test.ts does the sum again.
 */
export const EXACT: Record<string, readonly [number, number]> = {
  'job-9-6': [0.995439, 0.465011],
  'job-8-6': [0.983927, 0.456914],
  'job-8-5': [0.972984, 0.454966],
  'job-7-5': [0.961472, 0.446868],
  'job-6-5': [0.949961, 0.438770],
  'bonus-8-5': [0.991660, 0.468684],
  'double-bonus-10-7': [1.001725, 0.479732],
  'bonus-deluxe-8-6': [0.984928, 0.475138],
  'ddb-9-6': [0.989808, 0.485463],
  'deuces-wild-full': [1.007620, 0.502400]
}

/** What comes back of every dollar bet, playing every hand right, in percent. */
export function featureReturn(payTableId: string, id: FeatureId): number {
  if (id === 'none') return PAY_TABLES[payTableId]!.returnPct
  const [all, dealtWinners] = EXACT[payTableId]!
  const f = FEATURES[id]
  const average = averageMultiplier(f)
  const back = id === 'lucky-dip' ? all * average : all + dealtWinners * (average - 1)
  return Math.round(back / f.cost * 10_000) / 100
}

/** The average result of 100 hands, in coins; below zero is a loss. */
export function per100Hands(payTableId: string, id: FeatureId, coins: number): number {
  return (featureReturn(payTableId, id) / 100 - 1) * FEATURES[id].cost * coins * 100
}
