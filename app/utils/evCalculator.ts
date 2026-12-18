import type { Card } from './cards'
import type { PayTableDef } from './payTables'
import { getPayForHand } from './payTables'
import { classifyForPayTable } from './classify'
import { forEachCombination } from './combinations'
import { cardLabel } from './cards'

export interface HoldAnalysis {
  heldIndices: number[]
  heldCards: Card[]
  expectedValue: number
  handDistribution: Record<string, number>
}

/**
 * Analyze all 32 possible hold patterns for a dealt hand.
 * For each pattern, evaluate every possible draw outcome and compute the EV.
 *
 * Returns all 32 options sorted by EV descending; on an exact tie the hold
 * that keeps more cards comes first.
 */
export function analyzeHand(
  dealt: Card[],
  payTable: PayTableDef,
  remainingDeck: Card[],
  coins: number
): HoldAnalysis[] {
  const results: HoldAnalysis[] = []

  // 32 hold patterns (5-bit bitmask: 0b00000 to 0b11111)
  for (let mask = 0; mask < 32; mask++) {
    const heldIndices: number[] = []
    const heldCards: Card[] = []
    const discardCount = 5 - popcount(mask)

    for (let i = 0; i < 5; i++) {
      if (mask & (1 << i)) {
        heldIndices.push(i)
        heldCards.push(dealt[i]!)
      }
    }

    const handDistribution: Record<string, number> = {}
    let totalPayout = 0
    let totalCombinations = 0

    if (discardCount === 0) {
      // Hold all 5 — one outcome
      const handName = classifyForPayTable(dealt, payTable)
      const payout = handName === 'Nothing' ? 0 : getPayForHand(payTable, handName, coins)
      handDistribution[handName] = 1
      totalPayout = payout
      totalCombinations = 1
    } else {
      // Enumerate all C(remainingDeck.length, discardCount) draw combos —
      // via callback, O(1) memory instead of materializing up to 1.5M arrays.
      // One reused hand buffer: held slots stay put, every non-held slot is
      // overwritten on every draw, so no stale cards can leak between draws.
      const finalHand: Card[] = [...dealt]

      forEachCombination(remainingDeck, discardCount, (drawCards) => {
        let drawIdx = 0
        for (let i = 0; i < 5; i++) {
          if (!(mask & (1 << i))) {
            finalHand[i] = drawCards[drawIdx]!
            drawIdx++
          }
        }

        const handName = classifyForPayTable(finalHand, payTable)
        handDistribution[handName] = (handDistribution[handName] || 0) + 1

        if (handName !== 'Nothing') {
          totalPayout += getPayForHand(payTable, handName, coins)
        }
        totalCombinations++
      })
    }

    // EV = average payout per coin wagered
    const expectedValue = totalPayout / (totalCombinations * coins)

    // Normalize distribution to probabilities
    const normalizedDist: Record<string, number> = {}
    for (const [hand, count] of Object.entries(handDistribution)) {
      normalizedDist[hand] = count / totalCombinations
    }

    results.push({
      heldIndices,
      heldCards,
      expectedValue,
      handDistribution: normalizedDist
    })
  }

  // Sort by EV descending. Exactly tied holds (quads with or without the
  // kicker, four deuces with or without the fifth card) list the one that
  // keeps more cards first, so the recommended play never discards a card
  // for nothing. Equal EVs are equal doubles here: each is one correctly
  // rounded division of exact integers.
  results.sort((a, b) =>
    b.expectedValue - a.expectedValue || b.heldIndices.length - a.heldIndices.length
  )

  return results
}

/**
 * Expand a sparse hand distribution into one row per pay-table hand plus
 * "Nothing", in pay-table order, zero-filling absent hands.
 *
 * The row count depends only on the pay table — never on the hold
 * selection — so UI lists built from this stay a constant height while
 * the player toggles holds.
 */
export function buildDisplayDistribution(
  distribution: Record<string, number>,
  payTable: PayTableDef
): { name: string, prob: number }[] {
  return [...payTable.hands.map(h => h.name), 'Nothing'].map(name => ({
    name,
    prob: distribution[name] ?? 0
  }))
}

/**
 * Format held cards as a readable string like "7♦ 7♣" or "Hold nothing"
 */
export function formatHeldCards(analysis: HoldAnalysis): string {
  if (analysis.heldCards.length === 0) return 'Discard all'
  if (analysis.heldCards.length === 5) return 'Hold all'
  return analysis.heldCards.map(c => cardLabel(c)).join(' ')
}

function popcount(n: number): number {
  let count = 0
  while (n) {
    count += n & 1
    n >>= 1
  }
  return count
}
