<script setup lang="ts">
import { useFitMachine } from '~/composables/useFitMachine'
import { useSkin } from '~/composables/useSkin'
import { PAY_TABLES, PAY_TABLE_GROUPS } from '~/utils/payTables'

const game = useGameStore()
const { skin, showPanels } = useSkin()
const machineColumn = ref<HTMLElement | null>(null)
useFitMachine(machineColumn, () => skin.value !== null, () => showPanels.value, () => game.payTableId, () => game.credits < game.coinsBet)
const rulesOpen = ref(false)
const confirmVariantOpen = ref(false)
const pendingVariantTableId = ref<string | null>(null)

function requestVariantChange(tableId: string) {
  const newVariant = PAY_TABLES[tableId]?.variant
  const currentVariant = game.payTable.variant

  // The tab of the game already being played is not a "reset to the first
  // pay table" button: on 8/5 it used to jump silently back to 9/6
  if (newVariant === currentVariant) return

  // No session to lose — just switch
  if (game.stats.handsPlayed === 0) {
    game.setPayTable(tableId)
    return
  }

  // Different variant with active session — confirm first
  pendingVariantTableId.value = tableId
  confirmVariantOpen.value = true
}

function confirmVariantChange() {
  if (pendingVariantTableId.value) {
    game.setPayTable(pendingVariantTableId.value)
  }
  confirmVariantOpen.value = false
  pendingVariantTableId.value = null
}

function cancelVariantChange() {
  confirmVariantOpen.value = false
  pendingVariantTableId.value = null
}

const currentGroup = computed(() =>
  PAY_TABLE_GROUPS.find(g => g.tables.includes(game.payTableId))
)

const currentVariantName = computed(() => game.payTable.variant)

function onGlobalKeydown(e: KeyboardEvent) {
  // Never steal Enter/Space from interactive elements — buttons, links,
  // selects and modal controls must keep their native keyboard behavior.
  const target = e.target as HTMLElement

  // 1-5 toggle the hold on that card, as on a machine's button deck. Digits
  // mean nothing to a focused button or link, so only text entry and open
  // dialogs are exempt.
  if (e.key >= '1' && e.key <= '5' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (target.closest('select, input, textarea, [role="dialog"]')) return
    if (e.repeat) return
    game.toggleHold(Number(e.key) - 1)
    return
  }

  if (target.closest('button, a, select, input, textarea, [role="dialog"]')) return

  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault()
    // A held key auto-repeats; without this it deals and draws hand after
    // hand with nothing held
    if (e.repeat) return
    game.dealOrDraw()
  }
}

// --- Session timeout (5 min inactivity) ---
let timeoutTimer: ReturnType<typeof setTimeout> | null = null
const TIMEOUT_MS = 5 * 60 * 1000

function resetTimeout() {
  if (timeoutTimer) clearTimeout(timeoutTimer)
  timeoutTimer = setTimeout(() => {
    if (game.stats.handsPlayed > 0 && !game.sessionEnded) {
      game.endSession()
    }
  }, TIMEOUT_MS)
}

function onActivity() {
  resetTimeout()
}

/**
 * A pointer click leaves the clicked button focused (Chromium, Firefox), and
 * a focused button takes the next Space/Enter as its own click — so after
 * clicking a toggle in a side panel, "Space to deal" re-fired that toggle.
 * Pointer clicks (detail > 0) hand the focus back; keyboard activations
 * (detail === 0) keep it, and dialogs manage their own focus.
 */
function onPointerClick(e: MouseEvent) {
  resetTimeout()
  if (e.detail === 0) return
  const button = (e.target as HTMLElement | null)?.closest?.('button')
  if (button && !button.closest('[role="dialog"]')) button.blur()
}

onMounted(() => {
  document.addEventListener('keydown', onGlobalKeydown)
  document.addEventListener('click', onPointerClick)
  document.addEventListener('keydown', onActivity)
  resetTimeout()
})

onUnmounted(() => {
  document.removeEventListener('keydown', onGlobalKeydown)
  document.removeEventListener('click', onPointerClick)
  document.removeEventListener('keydown', onActivity)
  if (timeoutTimer) clearTimeout(timeoutTimer)
})
</script>

<template>
  <div
    class="vp-page"
    :class="{ skinned: skin }"
    :data-skin="skin?.id"
  >
    <SkinScene
      v-if="skin"
      :skin="skin"
    />

    <!-- TOP NAV -->
    <div class="vp-nav">
      <div class="vp-nav__inner">
        <button
          v-for="group in PAY_TABLE_GROUPS"
          :key="group.variant"
          class="vp-nav__tab"
          :class="{ 'vp-nav__tab--active': group.tables.includes(game.payTableId) }"
          :disabled="!game.canBet"
          @click="requestVariantChange(group.tables[0]!)"
        >
          {{ group.variant }}
        </button>
        <button
          class="vp-nav__tab"
          @click="rulesOpen = true"
        >
          {{ currentVariantName }} Rules
        </button>
      </div>
      <!-- Reserved space for sub-tabs — prevents layout shift -->
      <div class="vp-nav__sub-slot">
        <div
          v-if="currentGroup && currentGroup.tables.length > 1"
          class="vp-nav__inner"
        >
          <button
            v-for="tableId in currentGroup.tables"
            :key="tableId"
            class="vp-nav__subtab"
            :class="{ 'vp-nav__subtab--active': game.payTableId === tableId }"
            :disabled="!game.canBet"
            @click="game.setPayTable(tableId)"
          >
            {{ PAY_TABLES[tableId]!.shortName }}
            ({{ PAY_TABLES[tableId]!.returnPct }}%)
          </button>
        </div>
      </div>
    </div>

    <RulesModal
      v-model:open="rulesOpen"
      :variant="currentVariantName"
    />

    <!-- Variant change confirmation -->
    <UModal
      v-model:open="confirmVariantOpen"
      title="Switch Game?"
      close-icon="i-lucide-x"
    >
      <template #body>
        <div class="space-y-3 text-sm">
          <p class="text-gray-300">
            Switching to <strong class="text-white">{{ PAY_TABLES[pendingVariantTableId!]?.variant }}</strong> will reset your current session.
          </p>
          <div class="bg-gray-800/60 rounded-lg p-3 text-xs font-mono space-y-1">
            <div class="flex justify-between">
              <span class="text-gray-400">Hands played</span>
              <span class="text-white">{{ game.stats.handsPlayed }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-400">Mistakes</span>
              <span :class="game.stats.totalMistakes > 0 ? 'text-red-400' : 'text-green-400'">{{ game.stats.totalMistakes }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-400">EV lost</span>
              <span class="text-amber-400">${{ game.stats.totalEVLost.toFixed(2) }}</span>
            </div>
          </div>
          <p class="text-gray-400 text-xs">
            Tip: Use "End Session" first to see how your play compared to the bot personas before switching.
          </p>
          <div class="flex gap-2 justify-end pt-2">
            <UButton
              variant="ghost"
              color="neutral"
              @click="cancelVariantChange"
            >
              Cancel
            </UButton>
            <UButton
              color="primary"
              @click="confirmVariantChange"
            >
              Switch Game
            </UButton>
          </div>
        </div>
      </template>
    </UModal>

    <!-- Info bar — matches NLH top bar pattern -->
    <div class="vp-infobar">
      <NuxtLink
        to="/"
        class="vp-infobar__back"
      >
        <span>&larr;</span> Home
      </NuxtLink>
      <div class="vp-infobar__center">
        <span
          v-if="game.stats.handsPlayed > 0 || game.phase !== 'idle'"
          class="vp-infobar__item"
        >Hand #{{ game.stats.handsPlayed + (game.phase === 'dealt' || game.phase === 'dealing' || game.phase === 'drawing' ? 1 : 0) }}</span>
        <span class="vp-infobar__item">{{ currentVariantName }} {{ game.payTable.shortName }}</span>
        <span class="vp-infobar__phase">{{ game.phase === 'idle' ? 'ready' : game.phase }}</span>
      </div>
      <div class="vp-infobar__right">
        <SkinPicker />
        <div class="vp-infobar__balance">
          <span class="vp-infobar__balance-label">Balance</span>
          <span
            class="vp-infobar__balance-value"
            :class="game.stats.totalReturned >= game.stats.totalWagered ? 'vp-infobar__balance-value--up' : 'vp-infobar__balance-value--down'"
          >
            ${{ game.creditsAsDollars }}
          </span>
        </div>
        <NuxtLink
          to="/history"
          class="vp-infobar__link"
        >History</NuxtLink>
      </div>
    </div>

    <!-- MAIN: three columns -->
    <div class="vp-main">
      <div
        v-show="showPanels"
        class="vp-col-left"
      >
        <BankrollPanel />
      </div>
      <div
        ref="machineColumn"
        class="vp-col-center"
      >
        <div
          v-if="skin"
          class="skin-sign"
          aria-hidden="true"
        >
          {{ skin.sign }}
        </div>
        <GameMachine />
      </div>
      <div
        v-show="showPanels"
        class="vp-col-right"
      >
        <TrainingPanel />
      </div>
    </div>

    <!-- BOTTOM FOOTER -->
    <div class="vp-footer">
      <AppFooter />
    </div>
  </div>
</template>

<style scoped>
/* Page shell — NOT flexbox column, just a plain block so children can be independently centered */
/* 100% (not 100vh) of the layout's scrolling <main>, which is the viewport less
   the top status bar — 100vh here would overflow the shell by the bar's height */
.vp-page {
  min-height: 100%;
  background: linear-gradient(180deg, #080812 0%, #121224 40%, #080812 100%);
}

/* NAV — absolutely positioned at top, full viewport width, text-align centered */
/* Info bar — NLH-style header */
.vp-infobar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 24px;
  max-width: 1400px;
  margin: 0 auto;
  width: 100%;
}

.vp-infobar__back {
  font-size: 0.75rem;
  color: #6b7280;
  text-decoration: none;
  transition: color 0.15s;
  display: flex;
  align-items: center;
  gap: 4px;
}

.vp-infobar__back:hover {
  color: #e5e7eb;
}

.vp-infobar__center {
  display: flex;
  align-items: center;
  gap: 12px;
}

.vp-infobar__item {
  font-size: 0.75rem;
  color: #9ca3af;
  font-family: 'Fira Code', monospace;
}

.vp-infobar__phase {
  font-size: 0.65rem;
  padding: 1px 8px;
  border-radius: 4px;
  background: rgba(31, 41, 55, 0.8);
  color: #d1d5db;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  font-family: 'Fira Code', monospace;
}

.vp-infobar__right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.vp-infobar__balance {
  display: flex;
  align-items: center;
  gap: 6px;
  background: rgba(31, 41, 55, 0.5);
  border: 1px solid rgba(55, 65, 81, 0.5);
  border-radius: 6px;
  padding: 3px 10px;
}

.vp-infobar__balance-label {
  font-size: 0.65rem;
  color: #6b7280;
}

.vp-infobar__balance-value {
  font-family: 'Fira Code', monospace;
  font-size: 0.85rem;
  font-weight: 700;
}

.vp-infobar__balance-value--up {
  color: var(--vp-win);
}

.vp-infobar__balance-value--down {
  color: var(--vp-loss);
}

.vp-infobar__link {
  font-size: 0.75rem;
  color: #6b7280;
  text-decoration: none;
  transition: color 0.15s;
}

.vp-infobar__link:hover {
  color: #e5e7eb;
}

.vp-nav {
  width: 100%;
  padding: 12px 16px 8px;
  text-align: center;
}

.vp-nav__inner {
  display: inline-flex;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: center;
}

.vp-nav__sub-slot {
  display: block;
  margin-top: 8px;
  min-height: 26px; /* reserves space even when empty */
  text-align: center;
}

.vp-nav__tab {
  /* ~40px tall: comfortable thumb target (WCAG 2.5.8) */
  padding: 10px 14px;
  border-radius: 6px;
  border: 1px solid rgba(51, 51, 88, 1);
  background: rgba(20, 20, 40, 0.9);
  color: #c0c4e8;
  font-size: 0.68rem;
  font-family: 'Fira Code', monospace;
  cursor: pointer;
  transition: all 0.15s;
}

.vp-nav__tab:disabled {
  opacity: 0.4;
  cursor: default;
}

.vp-nav__tab--active {
  border-color: var(--vp-gold);
  background: rgba(201, 162, 39, 0.12);
  color: var(--vp-gold-bright);
}

.vp-nav__subtab {
  padding: 8px 12px;
  border-radius: 4px;
  border: 1px solid rgba(40, 40, 74, 1);
  background: rgba(20, 20, 40, 0.7);
  color: #b0b8d8;
  font-size: 0.6rem;
  font-family: 'Fira Code', monospace;
  cursor: pointer;
  transition: all 0.15s;
}

.vp-nav__subtab:disabled {
  opacity: 0.4;
  cursor: default;
}

.vp-nav__subtab--active {
  border-color: var(--vp-gold);
  color: var(--vp-gold-bright);
  background: rgba(201, 162, 39, 0.08);
}

/* MAIN — three columns, centered as a group */
.vp-main {
  display: flex;
  justify-content: center;
  gap: 16px;
  padding: 8px 16px;
  align-items: flex-start;
}

.vp-col-left,
.vp-col-right {
  width: 280px;
  flex-shrink: 0;
  position: sticky;
  top: 12px;
  /* 12px gutter top and bottom, inside the viewport less the 37px status bar */
  max-height: calc(100vh - 61px);
  overflow-y: auto;
}

.vp-col-center {
  flex-shrink: 0;
}

/* Narrow viewports — stack the three columns, machine first */
@media (max-width: 1100px) {
  .vp-main {
    flex-direction: column;
    align-items: center;
  }

  .vp-col-left,
  .vp-col-right {
    width: 100%;
    max-width: 740px;
    position: static;
    max-height: none;
    overflow-y: visible;
  }

  .vp-col-center {
    order: -1;
    width: 100%;
    max-width: 740px;
    flex-shrink: 1;
    display: flex;
    justify-content: center;
  }

  .vp-infobar {
    flex-wrap: wrap;
    row-gap: 4px;
    padding: 6px 12px;
  }
}

/* FOOTER — full viewport width, centered; the shared AppFooter supplies the
   nav itself (its top border replaces the old vp-footer border) */
.vp-footer {
  width: 100%;
  padding: 0 16px 16px;
}
</style>
