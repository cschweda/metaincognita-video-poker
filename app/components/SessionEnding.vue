<!-- The end of a session: what you left with, how you got there, and the part you controlled. -->
<script setup lang="ts">
import { computed } from 'vue'
import { formatDollars, formatMistakeCost } from '~/utils/format'

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ again: [] }>()
const game = useGameStore()

const dollars = (coins: number) => `$${formatDollars(Math.abs(coins), game.denomination)}`
const title = computed(() => {
  if (game.goal !== null && game.credits >= game.goal) return 'You made it!'
  if (game.credits === 0) return 'The money\'s gone'
  if (game.netCoins > 0) return 'You quit while you were ahead'
  return game.netCoins < 0 ? 'You kept some of it' : 'You broke even'
})
const best = computed(() => game.handHistory.reduce((a, h) => h.payout - h.bet > (a ? a.payout - a.bet : 0) ? h : a, null as typeof game.handHistory[number] | null))
/** The most you had after any hand. Credits added in practice would blur it, so only for a goal. */
const peak = computed(() => game.goal === null
  ? null
  : game.handHistory.reduce((a, h) => h.balanceAfter > Math.max(game.bought, game.credits, a?.balanceAfter ?? 0) ? h : a, null as typeof game.handHistory[number] | null))
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    description="How the session went."
    close-icon="i-lucide-x"
  >
    <template #body>
      <div
        class="space-y-4 text-sm text-gray-200"
        data-test="ending"
      >
        <div class="rounded-xl border border-amber-400/50 bg-gray-900 px-4 py-4 text-center">
          <p>You brought {{ dollars(game.bought) }} and left with</p>
          <p
            class="font-mono text-5xl font-extrabold text-amber-300"
            data-test="ending-money"
          >
            {{ dollars(game.credits) }}
          </p>
          <p
            class="mt-1 text-lg font-bold"
            :class="game.netCoins < 0 ? 'text-red-400' : 'text-green-400'"
            data-test="ending-net"
          >
            {{ game.netCoins === 0 ? 'Even' : `${dollars(game.netCoins)} ${game.netCoins > 0 ? 'ahead' : 'behind'}` }}
          </p>
        </div>
        <ul class="space-y-2">
          <li v-if="best">
            Your best hand was a <strong class="text-white">{{ best.handResult }}</strong>, worth {{ dollars(best.payout) }}.
          </li>
          <li
            v-if="peak"
            data-test="ending-peak"
          >
            You had <strong class="text-white">{{ dollars(peak.balanceAfter) }}</strong> after hand {{ peak.handNumber }} of {{ game.stats.handsPlayed }}. Nobody can tell a high point until it has passed, which is what a goal is for.
          </li>
          <li data-test="ending-mistakes">
            <template v-if="game.stats.totalMistakes === 0">
              You made <strong class="text-white">no mistakes</strong> in {{ game.stats.handsPlayed }} {{ game.stats.handsPlayed === 1 ? 'hand' : 'hands' }}. The rest was luck.
            </template>
            <template v-else>
              {{ game.stats.totalMistakes }} {{ game.stats.totalMistakes === 1 ? 'mistake' : 'mistakes' }} cost you
              <strong class="text-white">{{ formatMistakeCost(game.stats.totalEVLost) }}</strong> on average. That part you control. The rest was luck.
            </template>
          </li>
        </ul>
        <section>
          <h3 class="mb-2 font-bold text-white">
            The same cards, played by others
          </h3>
          <PersonaComparison compact />
        </section>
        <div class="flex flex-wrap justify-end gap-2">
          <UButton
            to="/"
            variant="ghost"
            color="neutral"
          >
            Change game or goal
          </UButton>
          <UButton
            color="primary"
            data-test="ending-again"
            @click="emit('again')"
          >
            New session
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
