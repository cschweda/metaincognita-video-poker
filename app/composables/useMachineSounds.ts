import { onUnmounted, watch } from 'vue'
import { useSkin } from '~/composables/useSkin'
import { useGameStore } from '~/stores/game'
import { play, playNotes } from '~/utils/casinoAudio'
import type { Note } from '~/utils/casinoAudio'
import { phrase, winMusic } from '~/utils/skins/music'
import type { Tune } from '~/utils/skins/types'
import { winTier } from '~/utils/winTier'

const INSERTED_COINS = 20

/**
 * Everything the machine is heard to do, in one place. It listens to what is on screen (the
 * phase, the cards face up, the holds, the credit meter), so a sound never runs ahead of a card.
 */
export function useMachineSounds(): void {
  const game = useGameStore()
  const { skin } = useSkin()

  // A skin's music. The next deal cuts off whatever is still playing.
  let stopTune = (): void => {}
  function music(make: (tune: Tune) => Note[]): void {
    stopTune()
    stopTune = skin.value === null ? () => {} : playNotes(make(skin.value.tune))
  }

  function onScreen() {
    return {
      phase: game.phase,
      faceUp: game.faceDown.filter(down => !down).length,
      held: game.held.join(),
      credits: game.credits,
      handsPlayed: game.stats.handsPlayed
    }
  }
  type Screen = ReturnType<typeof onScreen>

  /** By what the hand did for the visitor: high pairs that only return the bet are even. */
  function playResult(): void {
    const paid = game.resultPayout
    if (paid > 0) play('coins', paid)
    if (paid < game.coinsBet) play('lose')
    else if (paid === game.coinsBet) play('push')
    else if (skin.value !== null) music(tune => winMusic(tune, winTier(paid, game.coinsBet, game.resultHandName)))
    else play(isFourOfAKindOrBetter() ? 'bigWin' : 'win')
  }

  /** Pay tables run from the best hand down, whatever this game calls its four of a kinds. */
  function isFourOfAKindOrBetter(): boolean {
    const lowestFour = game.payTable.hands.findLastIndex(h => h.name.startsWith('Four'))
    return game.winningRowIndex >= 0 && game.winningRowIndex <= lowestFour
  }

  watch(onScreen, (now: Screen, before: Screen) => {
    if (now.phase !== before.phase) {
      if (now.phase === 'idle') stopTune()
      if (now.phase === 'dealing') {
        play('coins', game.coinsBet)
        music(tune => phrase(tune, 'deal'))
      }
      if (now.phase === 'drawing') music(tune => phrase(tune, 'draw'))
      if (now.phase === 'drawing' && now.faceUp < before.faceUp) play('flip')
      if (now.phase === 'result') playResult()
    }
    // a machine cleared for a new game turns its cards down without a sound
    if (now.phase !== 'idle' && now.faceUp > before.faceUp) play('card')
    if (now.phase === 'dealt' && before.phase === 'dealt' && now.held !== before.held) play('click')
    // more credits with the same hand on screen: the visitor put money in
    if (now.phase === before.phase && now.credits > before.credits && now.handsPlayed === before.handsPlayed) {
      play('coins', INSERTED_COINS)
    }
  })

  watch(() => game.cashedOut, (out) => {
    if (out && game.credits > 0) play('coins', INSERTED_COINS)
  })
  watch(skin, () => stopTune())
  onUnmounted(() => stopTune())
}
