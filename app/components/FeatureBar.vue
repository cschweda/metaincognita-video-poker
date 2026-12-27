<!-- What you're betting on top of the cards, over the hand, and the multiplier when there is one. -->
<script setup lang="ts">
import { computed } from 'vue'
import { formatDollars } from '~/utils/format'
import { FEATURE_LIST, FEATURES } from '~/utils/multipliers'

const game = useGameStore()
const dollars = (coins: number) => `$${formatDollars(coins, game.denomination)}`
const feature = computed(() => FEATURES[game.feature])

/** Too little left for the extra, but enough to go on without it */
const short = computed(() => game.canBet && !game.cashedOut && game.credits < game.betTotal && game.credits >= game.coinsBet)

const line = computed(() => {
  if (game.cashedOut) return ''
  if (short.value) {
    return `${feature.value.name} needs ${dollars(game.betTotal)} a hand. Regular play needs ${dollars(game.coinsBet)}.`
  }
  if (game.feature === 'head-start') {
    if (game.phase === 'dealt') return game.multiplier === null ? 'Not dealt a winner, so no multiplier this time' : 'if this hand pays. The best cards to hold stay the same.'
  }
  if (game.phase === 'result' && game.multiplier !== null && game.resultPayout === 0) return 'but the hand didn\'t pay, so there was nothing to multiply'
  if (game.phase === 'result' && game.multiplier !== null) return `turned ${dollars(game.resultPayout / game.multiplier)} into ${dollars(game.resultPayout)}`
  return feature.value.how
})
</script>

<template>
  <div
    class="feature"
    data-test="feature-bar"
  >
    <div
      class="feature__pick"
      role="group"
      aria-label="Extra bet"
    >
      <button
        v-for="f in FEATURE_LIST"
        :key="f.id"
        type="button"
        :aria-pressed="game.feature === f.id"
        :disabled="!game.canBet || game.cashedOut"
        :data-test="`feature-${f.id}`"
        @click="game.setFeature(f.id)"
      >
        {{ f.name }} <span>{{ dollars(game.coinsBet * f.cost) }}</span>
      </button>
    </div>
    <p
      class="feature__line"
      role="status"
      data-test="feature-line"
    >
      <strong
        v-if="game.multiplier !== null && !short"
        :key="`${game.stats.handsPlayed}-${game.multiplier}`"
        data-test="multiplier"
      >×{{ game.multiplier }}</strong>
      {{ line }}
    </p>
  </div>
</template>

<style scoped>
.feature { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; }
.feature__pick { display: flex; gap: 6px; }
.feature__pick button { min-height: 30px; padding: 4px 11px; border: 1px solid #5a5a86; border-radius: 16px; background: #14142a; color: #dcdcf6; font-size: 0.74rem; font-weight: 700; white-space: nowrap; cursor: pointer; }
.feature__pick button span { margin-left: 3px; color: #b9b9dc; font: 600 0.7rem 'Fira Code', monospace; }
.feature__pick button[aria-pressed="true"] { border-color: #ffe08a; background: #3a2c08; color: #ffe65a; }
.feature__pick button[aria-pressed="true"] span { color: #ffe9a8; }
.feature__pick button:disabled { cursor: default; }
.feature__pick button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
.feature__line { flex: 1 1 260px; display: flex; align-items: center; gap: 8px; min-height: 34px; margin: 0; font-size: 0.78rem; line-height: 1.25; color: #dcdcf6; }
.feature__line strong { padding: 1px 12px; border-radius: 10px; background: linear-gradient(#ffe65a, #f39a1e); color: #2a0a1a; font: 800 1.45rem/1.3 'Fira Code', monospace; box-shadow: 0 0 18px #ffb84a99; }
@media (prefers-reduced-motion: no-preference) {
  .feature__line strong { animation: feature-in 0.45s ease-out; }
}
@keyframes feature-in { 0% { transform: scale(0.4) rotate(-8deg); } 65% { transform: scale(1.18); } 100% { transform: none; } }
@media (max-width: 640px) {
  .feature { justify-content: center; }
  .feature__pick { gap: 4px; }
  .feature__pick button { padding: 4px 7px; font-size: 0.68rem; }
  .feature__pick button span { margin-left: 0; font-size: 0.64rem; }
  .feature__line { flex-basis: 100%; justify-content: center; font-size: 0.72rem; }
}
</style>
