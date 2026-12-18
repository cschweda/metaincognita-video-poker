import type { HoldAnalysis } from './evCalculator'
import { describeHold, describeEvGap } from './holdDescription'
import type { PayTableDef } from './payTables'
import { getPayForHand } from './payTables'

/**
 * Teaching copy for the optimal play, shared by the dealt-phase headline
 * and the result-phase recap (previously duplicated computeds).
 */

/** Human-readable optimal play description like "Hold the pair of Sevens". */
export function optimalHoldDescription(optimal: HoldAnalysis | null, isDeucesWild: boolean): string {
  if (!optimal) return ''
  return describeHold(optimal.heldCards, isDeucesWild)
}

/**
 * Brief explanation of WHY the optimal play is best.
 *
 * With a pay table the outcomes are ranked by what they add to the hold's
 * EV (probability × payout), not by how often they happen: four to a royal
 * is held for the 2.1% royal, not for the 19% chance of a high pair.
 * Without one they fall back to probability order.
 */
export function optimalHoldReason(
  optimal: HoldAnalysis | null,
  allOptions: HoldAnalysis[],
  payTable?: PayTableDef,
  coins = 5
): string {
  if (!optimal) return ''

  const dist = optimal.handDistribution
  const weight = (name: string, prob: number) =>
    payTable ? prob * getPayForHand(payTable, name, coins) : prob
  // Paying hands, biggest contribution first (probability breaks ties)
  const payingHands = Object.entries(dist)
    .filter(([name]) => name !== 'Nothing')
    .sort((a, b) => weight(b[0], b[1]) - weight(a[0], a[1]) || b[1] - a[1])

  const totalWinPct = payingHands.reduce((sum, [, p]) => sum + p, 0) * 100

  if (payingHands.length === 0) {
    return 'No realistic winning draws — minimize losses.'
  }

  // Check if it's a pat hand (hold all 5)
  if (optimal.heldIndices.length === 5) {
    // Quads with a kicker that pays nothing extra, four deuces with a fifth
    // card: discarding it is worth exactly the same, so say that instead
    const runnerUp = allOptions[1]
    if (runnerUp && optimal.expectedValue - runnerUp.expectedValue < 1e-9) {
      return 'Already a made hand — a draw cannot improve it.'
    }
    return 'Already a made hand — any draw risks losing it.'
  }

  // The outcomes that carry the most of the hold's value
  const top = payingHands.slice(0, 3)
  const parts: string[] = []

  for (const [name, prob] of top) {
    // A royal draw is ~2% (or 0.1% from three cards): keep the second decimal
    // for rare outcomes so they do not print as "0.0%"
    const pct = (prob * 100).toFixed(prob < 0.01 ? 2 : 1)
    parts.push(`${pct}% chance of ${name}`)
  }

  let reason = parts.join(', ')

  // Add overall win probability
  if (totalWinPct > 0) {
    reason += `. Total win probability: ${totalWinPct.toFixed(1)}%.`
  }

  // Compare to second-best option
  if (allOptions.length >= 2) {
    const secondBest = allOptions[1]!
    reason += ` ${describeEvGap(optimal.expectedValue, secondBest.expectedValue)}`
  }

  return reason
}
