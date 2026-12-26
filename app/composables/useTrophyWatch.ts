import { watch } from 'vue'
import { useAnalysisStore } from '~/stores/analysis'
import { useGameStore } from '~/stores/game'
import { useTrophyStore } from '~/stores/trophies'
import { CLEAN, EXPERT, longestCleanRun, SOLO } from '~/utils/trophies'

/** Watches the play and hands out trophies. It only reads the game. Rules and Story report themselves. */
export function useTrophyWatch(): void {
  const game = useGameStore()
  const lab = useAnalysisStore()
  const trophies = useTrophyStore()

  watch(() => game.stats.handsPlayed, (hands) => {
    if (hands === 0) return
    trophies.earn('first-hand')
    trophies.played(game.payTableId)
    if (game.resultPayout === game.coinsBet) trophies.earn('push')
  })
  // Hands are graded a moment after they are played, so this follows the grades
  watch(() => [longestCleanRun(game.handHistory, false), longestCleanRun(game.handHistory, true)] as const, ([clean, solo]) => {
    if (clean >= CLEAN) trophies.earn('clean')
    if (solo >= SOLO) trophies.earn('solo')
    if (solo >= EXPERT) trophies.earn('expert')
  })
  watch(() => game.cashedOut, (out) => {
    if (!out) return
    if (game.goal !== null) trophies.earn('session')
    if (game.netCoins > 0) trophies.earn('ahead')
  })
  watch(() => lab.status, (status) => {
    if (status === 'done') trophies.earn('lab')
  })
}
