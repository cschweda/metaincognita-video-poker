<!-- The session so far: what won, what lost, and how well it was played. -->
<script setup lang="ts">
import { FEATURES } from '~/utils/multipliers'
import { computed } from 'vue'
import { formatDollars } from '~/utils/format'
import { summarize } from '~/utils/sessionStats'

const open = defineModel<boolean>('open', { default: false })
const game = useGameStore()

/** The machine you are at, unless the session has been to others. */
const tables = computed(() => game.tablesPlayed.length === 0 ? [game.payTable] : game.tablesPlayed)
const stats = computed(() => summarize(game.handHistory, [...new Set(tables.value.flatMap(t => t.hands.map(h => h.name)))]))
const money = (coins: number) => `${coins < 0 ? '−' : coins > 0 ? '+' : ''}$${formatDollars(Math.abs(coins), game.denomination)}`
const plural = (n: number) => `${n} ${n === 1 ? 'hand' : 'hands'}`
const totals = computed(() => [
  { id: 'won', label: 'Won', value: money(stats.value.wonCoins), note: plural(stats.value.won), tone: 'text-green-400' },
  { id: 'lost', label: 'Lost', value: money(-stats.value.lostCoins), note: plural(stats.value.lost), tone: 'text-red-400' },
  { id: 'net', label: 'Overall', value: money(stats.value.net), note: plural(stats.value.hands), tone: stats.value.net < 0 ? 'text-red-400' : 'text-green-400' }
])
</script>

<template>
  <UModal
    v-model:open="open"
    :title="tables.length > 1 ? `Stats: ${tables.length} machines` : `Stats: ${tables[0]!.variant} ${tables[0]!.shortName}`"
    description="Every hand this session: what won, what lost, and how well you played it."
    close-icon="i-lucide-x"
  >
    <template #body>
      <p
        v-if="stats.hands === 0"
        class="py-6 text-center text-sm text-gray-300"
        data-test="stats-empty"
      >
        No hands yet. Play one, and it shows up here.
      </p>
      <div
        v-else
        class="space-y-4 text-sm text-gray-300"
        data-test="stats"
      >
        <dl class="grid grid-cols-3 gap-2 text-center">
          <div
            v-for="t in totals"
            :key="t.id"
            class="rounded-lg border border-gray-700 bg-gray-900 px-2 py-3"
          >
            <dt class="text-xs">
              {{ t.label }}
            </dt>
            <dd
              class="font-mono text-lg font-bold"
              :class="t.tone"
              :data-test="`stats-${t.id}`"
            >
              {{ t.value }}
            </dd>
            <dd class="text-xs text-gray-400">
              {{ t.note }}
            </dd>
          </div>
        </dl>
        <p v-if="stats.even > 0">
          {{ plural(stats.even) }} only returned the bet.
        </p>
        <p>
          The machine has paid back <strong class="text-white">{{ game.effectiveReturn.toFixed(1) }}%</strong>.
          With perfect play {{ game.payTable.variant }} {{ game.payTable.shortName }} averages {{ game.expectedReturn }}%{{ game.feature === 'none' ? '' : ` with ${FEATURES[game.feature].name}` }}, but only over a very large number of hands. A session is mostly luck.
        </p>
        <p data-test="stats-mistakes">
          <strong class="text-white">{{ game.stats.totalMistakes }}</strong>
          {{ game.stats.totalMistakes === 1 ? 'mistake' : 'mistakes' }}, worth
          <strong class="text-white">${{ game.stats.totalEVLost.toFixed(2) }}</strong> on average. That part is not luck.
        </p>
        <table
          v-if="stats.byHand.length > 0"
          class="w-full text-left"
        >
          <caption class="sr-only">
            Paying hands this session
          </caption>
          <thead class="text-xs text-gray-400">
            <tr>
              <th scope="col">
                Hand
              </th>
              <th
                scope="col"
                class="text-right"
              >
                Times
              </th>
              <th
                scope="col"
                class="text-right"
              >
                Paid
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in stats.byHand"
              :key="row.name"
              class="border-t border-gray-800"
            >
              <td class="py-1">
                {{ row.name }}
              </td>
              <td class="text-right font-mono">
                {{ row.times }}
              </td>
              <td class="text-right font-mono">
                ${{ formatDollars(row.paid, game.denomination) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </UModal>
</template>
