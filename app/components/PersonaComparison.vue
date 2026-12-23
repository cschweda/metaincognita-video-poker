<script setup lang="ts">
import { PERSONAS } from '~/utils/botPersonas'
import { returnTier, RETURN_TIER_TEXT, formatSignedDollars } from '~/utils/format'

// One source for the bot-comparison rows — this block used to be
// implemented twice (TrainingPanel + history page) with triplicated
// return-tier thresholds and net math.
withDefaults(defineProps<{
  showIntro?: boolean
  showNote?: boolean
  /** Sidebar fit (280px column): style label on its own line, smaller figures */
  compact?: boolean
}>(), {
  showIntro: false,
  showNote: false,
  compact: false
})

const game = useGameStore()

interface ComparisonRow {
  key: string
  name: string
  style: string
  returnPct: number
  netCoins: number
  isYou: boolean
}

const rows = computed<ComparisonRow[]>(() => [
  {
    key: 'you',
    name: 'You',
    style: 'Your actual plays',
    returnPct: game.effectiveReturn,
    netCoins: game.stats.totalReturned - game.stats.totalWagered,
    isYou: true
  },
  ...game.personaResults.map(pr => ({
    key: pr.personaId,
    name: pr.personaName,
    style: PERSONAS.find(p => p.id === pr.personaId)?.style ?? '',
    returnPct: pr.returnPct,
    netCoins: pr.totalPayout - pr.totalWagered,
    isYou: false
  }))
])
</script>

<template>
  <div>
    <p
      v-if="showIntro"
      class="text-xs text-gray-400 leading-relaxed mb-3"
    >
      Your {{ game.stats.handsPlayed }} dealt hands replayed through 4 player personas.
      Same cards, different strategies — same luck, different skill.
    </p>

    <div class="space-y-2">
      <div
        v-for="row in rows"
        :key="row.key"
        class="flex items-center justify-between rounded-lg px-3 py-2"
        :class="row.isYou
          ? 'bg-blue-900/20 border border-blue-800/30'
          : 'bg-gray-800/40'"
      >
        <div class="min-w-0">
          <span
            class="font-semibold"
            :class="[row.isYou ? 'text-white' : 'text-gray-200', compact ? 'text-xs block' : 'text-sm']"
          >{{ row.name }}</span>
          <span
            class="text-[0.6rem] text-gray-400"
            :class="compact ? 'block' : 'ml-2'"
          >{{ row.style }}</span>
        </div>
        <div
          class="flex items-center font-mono shrink-0"
          :class="compact ? 'gap-2 text-xs' : 'gap-3 text-sm'"
        >
          <span
            class="font-bold"
            :class="RETURN_TIER_TEXT[returnTier(row.returnPct)]"
          >
            {{ row.returnPct.toFixed(2) }}%
          </span>
          <span :class="row.netCoins >= 0 ? 'text-green-400' : 'text-red-400'">
            {{ formatSignedDollars(row.netCoins, game.denomination) }}
          </span>
        </div>
      </div>
    </div>

    <p
      v-if="showNote"
      class="text-xs text-gray-400 leading-relaxed mt-3"
    >
      These are actual results, so luck on the draw moves them: over one session a weaker
      player can finish ahead of Perfect Pat. EV Lost is the cost of your mistakes.
    </p>
  </div>
</template>
