<script setup lang="ts">
import { formatDollars } from '~/utils/format'

const game = useGameStore()

// Getting your own bet back is not a win, and does not look like one
const isPush = computed(() => game.resultPayout > 0 && game.resultPayout === game.handBet)
// An extra bet can pay less than it cost. That is not a win either
const isShort = computed(() => game.resultPayout > 0 && game.resultPayout < game.handBet)
const isWin = computed(() => game.resultPayout > game.handBet)
</script>

<template>
  <div
    role="status"
    aria-live="polite"
    class="result-display"
  >
    <Transition name="result-pop">
      <div
        v-if="game.resultHandName !== null || game.phase === 'result'"
        class="result-display__text"
        :class="{
          'result-display__text--win': isWin,
          'result-display__text--loss': !isWin && game.phase === 'result'
        }"
      >
        <template v-if="isWin">
          &#9473;&#9473; {{ game.resultHandName }} &mdash; ${{ formatDollars(game.resultPayout, game.denomination) }} &#9473;&#9473;
        </template>
        <template v-else-if="isPush">
          {{ game.resultHandName }}: your ${{ formatDollars(game.resultPayout, game.denomination) }} back
        </template>
        <template v-else-if="isShort">
          {{ game.resultHandName }}: ${{ formatDollars(game.resultPayout, game.denomination) }} back of ${{ formatDollars(game.handBet, game.denomination) }}
        </template>
        <template v-else-if="game.phase === 'result'">
          No Win
        </template>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.result-display {
  text-align: center;
  min-height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'Fira Code', monospace;
}

.result-display__text {
  font-size: clamp(0.8rem, 2.2vw, 1.2rem);
  font-weight: 700;
  letter-spacing: 0.06em;
}

.result-display__text--win {
  color: var(--vp-gold-bright);
  text-shadow: 0 0 16px rgba(255, 214, 10, 0.4);
  animation: pop 0.3s ease-out;
}

.result-display__text--loss {
  /* Muted relative to a win, but must stay readable (WCAG AA) */
  color: var(--vp-muted-strong);
}

.result-pop-enter-active {
  animation: pop 0.3s ease-out;
}

@keyframes pop {
  0% { transform: scale(0.92); opacity: 0.5; }
  50% { transform: scale(1.03); }
  100% { transform: scale(1); opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .result-display__text--win,
  .result-pop-enter-active {
    animation-duration: 0.01ms !important;
  }
}
</style>
