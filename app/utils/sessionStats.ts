import type { HandHistoryEntry } from '~/stores/game'

export interface SessionSummary {
  hands: number
  won: number
  lost: number
  even: number
  /** coins, after the bet */
  wonCoins: number
  lostCoins: number
  net: number
  /** how often each paying hand came up, in the order given, leaving out the ones that did not */
  byHand: { name: string, times: number, paid: number }[]
}

/** The session added up from its hands. `bet` is the coins every hand is played for. */
export function summarize(history: readonly HandHistoryEntry[], bet: number, handNames: readonly string[]): SessionSummary {
  const s: SessionSummary = { hands: history.length, won: 0, lost: 0, even: 0, wonCoins: 0, lostCoins: 0, net: 0, byHand: [] }
  const counts = new Map(handNames.map(name => [name, { name, times: 0, paid: 0 }]))
  for (const { payout, handResult } of history) {
    const net = payout - bet
    s.net += net
    if (net > 0) {
      s.won++
      s.wonCoins += net
    } else if (net < 0) {
      s.lost++
      s.lostCoins -= net
    } else {
      s.even++
    }
    const row = handResult === null ? undefined : counts.get(handResult)
    if (row) {
      row.times++
      row.paid += payout
    }
  }
  s.byHand = [...counts.values()].filter(row => row.times > 0)
  return s
}
