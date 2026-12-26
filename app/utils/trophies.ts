// The trophies. As in metaincognita-slots, every one is for trying or learning
// something: none needs a bigger bet, a long session or a big win, because those
// would teach people to chase.
import type { HandHistoryEntry } from '~/stores/game'
import { PAY_TABLES, PAY_TABLE_GROUPS } from '~/utils/payTables'

export type Tier = 'bronze' | 'silver' | 'gold' | 'platinum'
export interface Trophy { id: string, name: string, how: string, tier: Tier }

export const CLEAN = 25
export const SOLO = 10
export const EXPERT = 50

export const TROPHIES: readonly Trophy[] = [
  { id: 'first-hand', name: 'First Draw', how: 'Play a hand', tier: 'bronze' },
  { id: 'push', name: 'Not Really a Win', how: 'Get paid exactly what you bet', tier: 'bronze' },
  { id: 'rules', name: 'Fine Print', how: 'Read the rules of a game', tier: 'bronze' },
  { id: 'story', name: 'Story Time', how: 'Read the story behind a game', tier: 'bronze' },
  { id: 'session', name: 'Called It a Night', how: 'Finish a session with a goal, win or lose', tier: 'bronze' },
  { id: 'ahead', name: 'Quit While You\'re Ahead', how: 'Cash out with more than you brought, by any amount', tier: 'silver' },
  { id: 'shop', name: 'Same Game, Different Price', how: 'Play two pay tables of the same game', tier: 'silver' },
  { id: 'lab', name: 'Lab Coat', how: 'Finish a run in the Lab', tier: 'silver' },
  { id: 'clean', name: 'Clean Hands', how: `Play ${CLEAN} hands in a row without a mistake`, tier: 'silver' },
  { id: 'solo', name: 'On Your Own', how: `Play ${SOLO} hands in a row without a mistake, with the optimal play hidden`, tier: 'silver' },
  { id: 'tour', name: 'Grand Tour', how: `Play all ${PAY_TABLE_GROUPS.length} games`, tier: 'gold' },
  { id: 'expert', name: 'No Help Needed', how: `Play ${EXPERT} hands in a row without a mistake, with the optimal play hidden`, tier: 'gold' },
  { id: 'legend', name: 'Perfect Pat\'s Equal', how: 'Earn every other trophy', tier: 'platinum' }
]

/** The longest run of hands played without a mistake. A hand that was never graded ends a run. */
export function longestCleanRun(history: readonly Pick<HandHistoryEntry, 'analyzed' | 'wasMistake' | 'hinted'>[], withoutHints: boolean): number {
  let best = 0
  let run = 0
  for (const h of history) {
    run = h.analyzed && !h.wasMistake && !(withoutHints && h.hinted) ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

/** The trophies that follow from the pay tables played and the ones already earned. */
export function followsFrom(tables: readonly string[], earned: readonly string[]): string[] {
  const out: string[] = []
  const variants = tables.map(id => PAY_TABLES[id]!.variant)
  if (new Set(variants).size < variants.length) out.push('shop')
  if (PAY_TABLE_GROUPS.every(g => variants.includes(g.variant))) out.push('tour')
  const all = new Set([...earned, ...out])
  if (TROPHIES.every(t => t.id === 'legend' || all.has(t.id))) out.push('legend')
  return out
}
