<script setup lang="ts">
import { PAY_TABLES, PAY_TABLE_GROUPS } from '~/utils/payTables'
import { VARIANT_RULES } from '~/utils/variantRules'
import { formatDollars } from '~/utils/format'
import { FEATURE_LIST, FEATURES, featureReturn, per100Hands } from '~/utils/multipliers'
import { BUY_IN, goalOdds, GOALS } from '~/utils/sessionGoal'

const game = useGameStore()
const router = useRouter()

const selectedTable = ref(game.payTableId)
// What to leave with. It takes effect when a session starts, never during one.
const goal = ref<number | null>(game.goal)
const money = (coins: number) => `$${formatDollars(coins, game.denomination).replace('.00', '')}`
const odds = computed(() => goal.value === null ? null : goalOdds(selectedTable.value, goal.value, game.feature))
const average = computed(() => per100Hands(selectedTable.value, game.feature, game.coinsBet))

/** Under PLAY: what the press will do. */
const playNote = computed(() => {
  if (sessionActive.value) return `You have ${money(game.credits)} on ${game.payTable.variant}`
  return goal.value === null ? 'Practice, no goal' : `Bring ${money(BUY_IN)}, leave with ${money(goal.value)}`
})

const rulesOpen = ref(false)
const rulesVariant = ref('')

const selectedPayTable = computed(() => PAY_TABLES[selectedTable.value] ?? PAY_TABLES['job-9-6']!)
const selectedRules = computed(() => VARIANT_RULES[selectedPayTable.value?.variant] ?? null)

// Which group is currently selected?
const selectedGroup = computed(() =>
  PAY_TABLE_GROUPS.find(g => g.tables.includes(selectedTable.value))
)

function selectGroup(group: typeof PAY_TABLE_GROUPS[number]) {
  // Select the first (best) pay table in the group
  selectedTable.value = group.tables[0]!
}

function openRules(variant: string) {
  rulesVariant.value = variant
  rulesOpen.value = true
}

// A session is in progress once a hand has been dealt. Starting a game or
// changing the denomination replaces it, so both ask first — they used to
// wipe the hand history silently, while the bottom bar's Game link resumed it.
const sessionActive = computed(() => !game.cashedOut && (game.stats.handsPlayed > 0 || game.phase !== 'idle'))

const confirmOpen = ref(false)
/** the machine being asked about; null when it is the denomination */
const nextTable = ref<string | null>(null)
const nextName = computed(() => nextTable.value === null ? '' : `${PAY_TABLES[nextTable.value]!.variant} ${PAY_TABLES[nextTable.value]!.shortName}`)
let pendingAction: (() => void) | null = null

function confirmIfSessionActive(action: () => void) {
  if (!sessionActive.value) {
    action()
    return
  }
  pendingAction = action
  confirmOpen.value = true
}

function confirmNewSession() {
  confirmOpen.value = false
  pendingAction?.()
  pendingAction = null
}

function cancelNewSession() {
  confirmOpen.value = false
  pendingAction = null
}

function startGame(tableId?: string) {
  const id = tableId || selectedTable.value
  selectedTable.value = id
  nextTable.value = id
  confirmIfSessionActive(() => {
    // Reset FIRST so phase is idle, then set pay table
    game.resetSession()
    game.setGoal(goal.value)
    game.setPayTable(id)
    router.push('/game')
  })
}

/** The session goes on at the machine just picked, with the money it has. */
function takeMoney() {
  confirmOpen.value = false
  pendingAction = null
  game.setPayTable(nextTable.value!)
  router.push('/game')
}

function changeDenomination(value: number) {
  if (value === game.denomination) return
  nextTable.value = null
  confirmIfSessionActive(() => game.setDenomination(value))
}
</script>

<template>
  <div class="min-h-full bg-gray-950 text-white">
    <div class="max-w-6xl mx-auto px-6 pt-4 pb-0 lg:pb-4 space-y-4">
      <div class="text-center space-y-1">
        <h1 class="text-3xl font-bold text-white">
          Video Poker Trainer
        </h1>
        <p class="text-gray-400 text-sm">
          You have {{ money(BUY_IN) }}. How much will you leave with?
        </p>
      </div>

      <!-- Session in progress: offer the way back before anything that resets it -->
      <div
        v-if="sessionActive"
        class="bg-primary-500/10 border border-primary-500/40 rounded-lg px-4 py-3 flex items-center justify-between gap-3 flex-wrap"
        data-test="resume-banner"
      >
        <div class="text-sm text-gray-200">
          Session in progress:
          <strong class="text-white">{{ game.payTable.variant }} {{ game.payTable.shortName }}</strong>,
          {{ game.stats.handsPlayed }} {{ game.stats.handsPlayed === 1 ? 'hand' : 'hands' }} played.
          <span class="text-gray-400">Pick another machine below and you can take your {{ money(game.credits) }} with you.</span>
        </div>
        <UButton
          to="/game"
          color="primary"
          size="sm"
        >
          Resume Session
        </UButton>
      </div>

      <UModal
        v-model:open="confirmOpen"
        :title="nextTable === null ? 'Start a new session?' : `Play ${nextName}?`"
        close-icon="i-lucide-x"
      >
        <template #body>
          <div class="space-y-3 text-sm">
            <template v-if="nextTable !== null">
              <UButton
                v-if="game.canMove"
                block
                size="lg"
                color="primary"
                data-test="take-money"
                @click="takeMoney"
              >
                {{ nextTable === game.payTableId ? `Keep playing with my ${money(game.credits)}` : `Take my ${money(game.credits)} there` }}
              </UButton>
              <p
                v-if="game.canMove"
                class="text-gray-300"
              >
                Your session goes on: same money, same hand history{{ game.goal === null ? '' : `, same ${money(game.goal)} goal` }}.
              </p>
              <p
                v-else-if="!game.canBet"
                class="text-gray-300"
                data-test="hand-out"
              >
                You have a hand in play on {{ game.payTable.variant }}. <NuxtLink
                  to="/game"
                  class="underline text-white"
                >Finish it</NuxtLink> and you can take your money with you.
              </p>
            </template>
            <p class="text-gray-300">
              {{ nextTable !== null ? `Starting over with ${money(BUY_IN)}` : 'This' }} ends your current session of
              <strong class="text-white">{{ game.stats.handsPlayed }} {{ game.stats.handsPlayed === 1 ? 'hand' : 'hands' }}</strong>
              on {{ game.payTable.variant }} {{ game.payTable.shortName }} and clears its hand history.
            </p>
            <div class="flex gap-2 justify-end pt-2">
              <UButton
                variant="ghost"
                color="neutral"
                @click="cancelNewSession"
              >
                Cancel
              </UButton>
              <UButton
                :variant="nextTable !== null && game.canMove ? 'outline' : 'solid'"
                :color="nextTable !== null && game.canMove ? 'neutral' : 'primary'"
                data-test="confirm-new-session"
                @click="confirmNewSession"
              >
                {{ nextTable === null ? 'Start New Session' : `Start over with ${money(BUY_IN)}` }}
              </UButton>
            </div>
          </div>
        </template>
      </UModal>

      <!-- Rules modal (can open for any variant) -->
      <RulesModal
        v-model:open="rulesOpen"
        :variant="rulesVariant"
      />

      <!-- The games on the left; on the right what to play for, and the way in.
           On a phone the right side falls in below, and PLAY stays at the foot. -->
      <div class="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
        <section
          aria-label="Games"
          class="space-y-4"
        >
          <!-- The games. The whole card is a mouse hit area;
               the title button is the keyboard/AT path (the card itself can't be
               a button/radio — it contains the Play Now / Rules buttons). -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              v-for="group in PAY_TABLE_GROUPS"
              :key="group.variant"
              class="rounded-lg px-4 py-3 border transition-all space-y-2 cursor-pointer"
              :class="selectedGroup?.variant === group.variant
                ? 'border-primary-500 bg-primary-500/10'
                : 'border-gray-700/40 bg-gray-800/40 hover:border-gray-600'"
              @click="selectGroup(group)"
            >
              <div class="flex items-center justify-between">
                <h2 class="text-sm font-semibold">
                  <button
                    type="button"
                    class="rounded focus-visible:outline-2 focus-visible:outline-primary-400"
                    :class="selectedGroup?.variant === group.variant ? 'text-white' : 'text-gray-200'"
                    :aria-pressed="selectedGroup?.variant === group.variant"
                    @click.stop="selectGroup(group)"
                  >
                    {{ group.variant }}
                  </button>
                </h2>
                <span
                  class="text-xs font-mono tabular-nums px-1.5 py-0.5 rounded"
                  :class="PAY_TABLES[group.tables[0]!]!.returnPct >= 100
                    ? 'bg-green-900/40 text-green-400'
                    : selectedGroup?.variant === group.variant
                      ? 'bg-primary-900/40 text-primary-400'
                      : 'bg-gray-800 text-gray-400'"
                >
                  {{ PAY_TABLES[group.tables[0]!]!.returnPct }}%
                </span>
              </div>
              <p class="text-xs text-gray-400 leading-snug">
                {{ group.description }}
              </p>
              <div class="text-xs text-gray-400">
                {{ PAY_TABLES[group.tables[0]!]!.classifier === 'deucesWild' ? 'Wild cards' : 'Standard deck' }}
                &middot; {{ group.tables.length }} pay table{{ group.tables.length > 1 ? 's' : '' }}
              </div>
              <div class="flex gap-2 pt-1">
                <button
                  class="flex-1 text-xs font-semibold py-1.5 rounded-md transition-all"
                  :class="selectedGroup?.variant === group.variant
                    ? 'bg-gray-600 text-white hover:bg-gray-500'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'"
                  @click.stop="startGame(group.tables[0]!)"
                >
                  Play Now
                </button>
                <button
                  class="text-xs font-semibold py-1.5 px-3 rounded-md border border-gray-600 text-gray-400 hover:text-white hover:border-gray-500 transition-all"
                  @click.stop="openRules(group.variant)"
                >
                  Rules
                </button>
              </div>
            </div>
          </div>

          <!-- Selected variant summary -->
          <div class="bg-gray-800/60 border border-primary-500/20 rounded-lg px-4 py-3 space-y-2">
            <div class="flex items-center justify-between">
              <div>
                <div class="text-sm font-semibold text-white">
                  {{ selectedPayTable.variant }}
                  <span class="text-primary-400 font-mono ml-1">{{ selectedPayTable.shortName }}</span>
                </div>
                <div class="text-xs text-gray-400 mt-0.5">
                  Return: <span
                    class="font-mono tabular-nums"
                    :class="selectedPayTable.returnPct >= 100 ? 'text-green-400' : 'text-gray-300'"
                  >{{ selectedPayTable.returnPct }}%</span>
                  <span class="mx-1.5 text-gray-600">&middot;</span>
                  {{ selectedPayTable.classifier === 'deucesWild' ? 'Wild card game' : 'Standard deck' }}
                  <span class="mx-1.5 text-gray-600">&middot;</span>
                  Min. hand: {{ selectedRules?.minPayingHand || 'Jacks or Better' }}
                </div>
              </div>
              <button
                class="text-xs text-primary-400 hover:text-primary-300 transition-colors font-semibold"
                @click="openRules(selectedPayTable.variant)"
              >
                View Rules
              </button>
            </div>
            <p
              v-if="selectedRules"
              class="text-xs text-gray-400 leading-relaxed"
            >
              {{ selectedRules.overview.slice(0, 200) }}{{ selectedRules.overview.length > 200 ? '...' : '' }}
            </p>
          </div>
        </section>

        <aside
          aria-label="Your session"
          class="contents lg:sticky lg:top-4 lg:block lg:space-y-3"
        >
          <fieldset class="bg-gray-800/40 border border-primary-500/40 rounded-lg px-4 py-3">
            <legend class="px-1 text-sm font-semibold text-white">
              Tonight's goal
            </legend>
            <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
              <button
                v-for="g in [...GOALS, null]"
                :key="String(g)"
                type="button"
                class="rounded-md border px-3 py-1.5 text-center transition-all"
                :class="goal === g ? 'border-primary-500 bg-primary-500/10 text-white' : 'border-gray-700/50 bg-gray-900/60 text-gray-300 hover:border-gray-600'"
                :aria-pressed="goal === g"
                :data-test="`goal-${g ?? 'none'}`"
                @click="goal = g"
              >
                <span class="block text-lg font-bold tabular-nums">{{ g === null ? 'Practice' : money(g) }}</span>
                <span class="block text-xs text-gray-400">{{ g === null ? 'no goal' : `win ${money(g - BUY_IN)}` }}</span>
              </button>
            </div>
            <p
              class="mt-2 text-xs text-gray-300"
              data-test="goal-note"
            >
              <template v-if="odds !== null">
                On {{ selectedPayTable.variant }} {{ selectedPayTable.shortName }}, about <strong class="text-white">{{ odds }} in 100</strong>
                people who play every hand right get there before the money runs out{{ game.feature === 'none' ? '' : `, with ${FEATURES[game.feature].name} on every hand` }}. There is no cash machine, and you can cash out whenever you like.
              </template>
              <template v-else>
                Play as long as you like, and add credits when you run out.
              </template>
            </p>
          </fieldset>

          <fieldset class="bg-gray-800/40 border border-gray-700/30 rounded-lg px-4 py-3">
            <legend class="px-1 text-sm font-semibold text-white">
              Multipliers
            </legend>
            <div class="grid grid-cols-3 gap-2">
              <button
                v-for="f in FEATURE_LIST"
                :key="f.id"
                type="button"
                class="rounded-md border px-1 py-1.5 text-center transition-all"
                :class="game.feature === f.id ? 'border-primary-500 bg-primary-500/10 text-white' : 'border-gray-700/50 bg-gray-900/60 text-gray-300 hover:border-gray-600'"
                :aria-pressed="game.feature === f.id"
                :disabled="!game.canBet"
                :data-test="`extra-${f.id}`"
                @click="game.setFeature(f.id)"
              >
                <span class="block text-sm font-bold">{{ f.name }}</span>
                <span class="block text-xs text-gray-400 tabular-nums">${{ formatDollars(game.coinsBet * f.cost, game.denomination) }} a hand</span>
              </button>
            </div>
            <p
              class="mt-2 text-xs text-gray-300"
              data-test="extra-note"
            >
              {{ FEATURES[game.feature].how }} Pays back <strong class="text-white">{{ featureReturn(selectedTable, game.feature) }}%</strong>.
              Played perfectly, 100 hands {{ average < 0 ? 'cost' : 'win' }}
              <strong class="text-white">${{ formatDollars(Math.abs(average), game.denomination) }}</strong> on average.
            </p>
          </fieldset>

          <!-- Pay table sub-selection (if variant has multiple) -->
          <div
            v-if="selectedGroup && selectedGroup.tables.length > 1"
            class="bg-gray-800/40 border border-gray-700/30 rounded-lg px-4 py-3 space-y-2"
          >
            <label class="text-sm font-medium text-gray-300 block">
              {{ selectedGroup.variant }} Pay Tables
            </label>
            <div class="grid grid-cols-5 gap-2">
              <button
                v-for="tableId in selectedGroup.tables"
                :key="tableId"
                class="flex flex-col items-center px-1 py-2 rounded-md border transition-all font-mono"
                :class="selectedTable === tableId
                  ? 'border-primary-500 bg-primary-500/10 text-white'
                  : 'border-gray-700/50 bg-gray-900/60 text-gray-300 hover:border-gray-600'"
                @click="selectedTable = tableId"
              >
                <span class="text-sm font-bold tabular-nums">
                  {{ PAY_TABLES[tableId]!.shortName }}
                </span>
                <span
                  class="text-xs tabular-nums mt-0.5"
                  :class="selectedTable === tableId
                    ? 'text-primary-400'
                    : PAY_TABLES[tableId]!.returnPct >= 100
                      ? 'text-green-400'
                      : 'text-gray-400'"
                >
                  {{ PAY_TABLES[tableId]!.returnPct }}%
                </span>
              </button>
            </div>
          </div>

          <!-- Denomination selector -->
          <div class="bg-gray-800/40 border border-gray-700/30 rounded-lg px-4 py-3">
            <label class="text-sm font-medium text-gray-300 mb-2 block">Denomination</label>
            <div class="flex gap-2">
              <button
                v-for="d in [0.25, 0.50, 1.00]"
                :key="d"
                class="px-4 py-2.5 rounded-md border font-mono text-sm transition-all tabular-nums"
                :class="game.denomination === d
                  ? 'border-primary-500 bg-primary-500/10 text-white'
                  : 'border-gray-700/50 bg-gray-900/60 text-gray-400 hover:border-gray-600'"
                @click="changeDenomination(d)"
              >
                ${{ d.toFixed(2) }}
              </button>
            </div>
            <p
              v-if="sessionActive"
              class="text-xs text-gray-400 mt-2"
            >
              Every figure in a session is priced at its denomination, so changing it starts a new session — you will be asked first.
            </p>
          </div>

          <!-- Always in view: at the foot of the window until its own place is reached -->
          <div class="sticky bottom-0 z-10 -mx-6 bg-gray-950 px-6 py-3 lg:mx-0 lg:px-0">
            <UButton
              size="xl"
              color="primary"
              block
              class="py-3"
              data-test="play"
              @click="startGame()"
            >
              <span class="text-center">
                <span class="block text-lg font-extrabold">PLAY {{ selectedPayTable.variant }} {{ selectedPayTable.shortName }}</span>
                <span class="block text-xs font-medium">{{ playNote }}</span>
              </span>
            </UButton>
          </div>
        </aside>
      </div>
    </div>
  </div>
</template>
