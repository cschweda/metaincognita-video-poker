<!-- Your money, over the machine: how much, up or down, how far to the goal, and the way out. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useCountUp } from '~/composables/useCountUp'
import { formatDollars } from '~/utils/format'

const game = useGameStore()
const shown = useCountUp(() => game.credits)
const dollars = (coins: number) => `$${formatDollars(Math.abs(coins), game.denomination)}`
const net = computed(() => shown.value - game.bought)

/** The last move, floating off the meter: the bet as it goes, the payout as it comes. */
const move = ref<{ id: number, coins: number } | null>(null)
watch(() => game.credits, (now, before) => {
  move.value = game.phase === 'idle' ? null : { id: (move.value?.id ?? 0) + 1, coins: now - before }
})

const asking = ref(false)
const endingOpen = ref(false)
watch(() => game.canBet, () => {
  asking.value = false
})
function cashOut(): void {
  game.cashOut()
  asking.value = false
  endingOpen.value = true
}
function again(): void {
  endingOpen.value = false
  game.resetSession()
}
</script>

<template>
  <section
    class="money"
    :class="{ 'is-goal': game.goalReached && !game.cashedOut }"
    aria-label="Your money"
    data-test="money-bar"
  >
    <div class="money__have">
      <span class="money__label">{{ game.cashedOut ? 'You left with' : 'Your money' }}</span>
      <strong data-test="money">{{ dollars(shown) }}</strong>
      <span
        v-if="move"
        :key="move.id"
        class="money__move"
        :class="move.coins < 0 ? 'is-down' : 'is-up'"
        aria-hidden="true"
      >{{ move.coins < 0 ? '−' : '+' }}{{ dollars(move.coins) }}</span>
    </div>
    <div class="money__middle">
      <span
        class="money__net"
        :class="net < 0 ? 'is-down' : net > 0 ? 'is-up' : ''"
        data-test="money-net"
      >{{ net === 0 ? 'Even' : `${net > 0 ? 'Up' : 'Down'} ${dollars(net)}` }}</span>
      <span
        v-if="game.goal !== null"
        class="money__goal"
        role="status"
        data-test="money-goal"
      >
        <template v-if="game.cashedOut">Session over</template>
        <template v-else-if="game.goalReached">You made it!</template>
        <template v-else-if="game.broke">The money's gone</template>
        <template v-else>Goal {{ dollars(game.goal) }}</template>
      </span>
      <span
        v-if="game.goal !== null"
        class="money__track"
        aria-hidden="true"
      >
        <i
          :class="net < 0 ? 'is-down' : 'is-up'"
          :style="{ width: `${Math.min(100, shown / game.goal * 100)}%` }"
        />
        <b :style="{ left: `${game.bought / game.goal * 100}%` }" />
      </span>
    </div>
    <div class="money__out">
      <template v-if="game.cashedOut">
        <button
          type="button"
          data-test="see-ending"
          @click="endingOpen = true"
        >
          Results
        </button>
        <button
          type="button"
          class="is-main"
          data-test="bar-again"
          @click="again"
        >
          New session
        </button>
      </template>
      <button
        v-else-if="game.goalReached || game.broke || asking"
        type="button"
        class="is-main"
        data-test="cash-out-now"
        @click="cashOut"
      >
        {{ game.broke ? 'Results' : `Take ${dollars(game.credits)}` }}
      </button>
      <button
        v-else
        type="button"
        :disabled="!game.canBet || game.stats.handsPlayed === 0"
        data-test="cash-out"
        @click="asking = true"
      >
        Cash out
      </button>
    </div>
    <SessionEnding
      v-model:open="endingOpen"
      @again="again"
    />
  </section>
</template>

<style scoped>
.money { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 4px 18px; max-width: 740px; width: 100%; margin: 0 auto 8px; padding: 6px 14px; border: 1px solid var(--vp-gold); border-radius: 14px; background: #0c0c1c; color: #fff; }
.money__have { position: relative; }
.money__label { display: block; font-size: 0.7rem; color: #d8d8f6; }
.money__have strong { display: block; font: 800 2.1rem/1 'Fira Code', monospace; font-variant-numeric: tabular-nums; color: #ffe65a; }
.money__move { position: absolute; left: 100%; bottom: 4px; margin-left: 6px; font: 800 1.05rem/1 'Fira Code', monospace; white-space: nowrap; opacity: 0; pointer-events: none; }
.money__middle { display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 4px 10px; justify-self: end; width: min(100%, 270px); }
.money__net { font-size: 1.05rem; font-weight: 800; }
.money__goal { font-size: 0.85rem; font-weight: 600; }
.money__track { position: relative; grid-column: 1 / -1; height: 8px; border-radius: 4px; background: #3c3c5c; }
.money__track i { position: absolute; inset: 0 auto 0 0; border-radius: 4px; }
.money__track b { position: absolute; top: -3px; bottom: -3px; width: 2px; background: #fff; }
.is-up { color: #5ff09a; }
.is-down { color: #ff9a9a; }
.money__track .is-up { background: #35d078; }
.money__track .is-down { background: #ff7070; }
.money__out { display: flex; gap: 8px; }
.money__out button { min-height: 40px; padding: 6px 14px; border: 2px solid #ffe08a; border-radius: 22px; background: transparent; color: #fff; font-size: 0.85rem; font-weight: 700; white-space: nowrap; cursor: pointer; }
.money__out button:hover:not(:disabled) { border-color: #fff; }
.money__out button:disabled { opacity: 0.55; cursor: default; }
.money__out .is-main { background: #ffe08a; color: #2a0a1a; }
.money__out button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
.is-goal { border-color: #5ff09a; box-shadow: 0 0 26px #35d07899; }
@media (prefers-reduced-motion: no-preference) {
  .money__move { animation: money-move 1.4s ease-out; }
  .money__track i { transition: width 0.5s; }
}
@keyframes money-move { 0% { opacity: 0; transform: translateY(8px); } 15%, 70% { opacity: 1; } 100% { opacity: 0; transform: translateY(-14px); } }
@media (max-width: 640px) {
  .money__move { display: none; }
  .money { gap: 4px 10px; padding: 5px 10px; margin-bottom: 6px; }
  .money__label { font-size: 0.65rem; }
  .money__have strong { font-size: 1.5rem; }
  .money__net { font-size: 0.85rem; }
  .money__goal { font-size: 0.72rem; }
  .money__middle { gap: 3px 6px; }
  .money__out { gap: 5px; }
  .money__out button { padding: 5px 10px; font-size: 0.75rem; }
}
</style>
