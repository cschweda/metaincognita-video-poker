import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import type { Card, Rank, Suit } from '../../app/utils/cards'
import type { HandHistoryEntry } from '../../app/stores/game'
import type { HoldAnalysis } from '../../app/utils/evCalculator'
import { useGameStore } from '../../app/stores/game'
import { useAnalysisStore } from '../../app/stores/analysis'
import { useTrophyStore } from '../../app/stores/trophies'

/**
 * Nuxt auto-imports these into every SFC; component tests mount the SFCs
 * with plain @vitejs/plugin-vue, so the test supplies them as globals.
 * Also activates a fresh Pinia.
 */
export function installNuxtGlobals(extra: Record<string, unknown> = {}) {
  Object.assign(globalThis as Record<string, unknown>, {
    computed, ref, watch, onMounted, onUnmounted,
    useGameStore, useAnalysisStore, useTrophyStore,
    useHead: () => {},
    defineOptions: () => {},
    useRoute: () => ({ path: '/' }),
    ...extra
  })
  setActivePinia(createPinia())
}

/** Stubs for the Nuxt UI / router components the SFCs reference. */
export const uiStubs = {
  UButton: { template: '<button><slot /></button>' },
  UIcon: true,
  UTooltip: { props: ['text'], template: '<span class="tooltip" :data-text="text"><slot /></span>' },
  UModal: { props: ['open', 'title'], template: '<div v-if="open" role="dialog"><h2>{{ title }}</h2><slot name="body" /></div>' },
  NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
}

const SUITS: Record<string, Suit> = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' }
const RANKS: Record<string, number> = { T: 10, J: 11, Q: 12, K: 13, A: 14 }

/** "As Kh 7d" -> cards */
export function cards(text: string): Card[] {
  return text.split(' ').map((t) => {
    const rank = (RANKS[t[0]!] ?? Number(t[0])) as Rank
    const suit = SUITS[t[1]!]!
    return { rank, suit, id: `${rank}${suit[0]}` }
  })
}

export function hold(heldIndices: number[], expectedValue: number, dealt: Card[] = [], handDistribution: Record<string, number> = {}): HoldAnalysis {
  return { heldIndices, heldCards: heldIndices.map(i => dealt[i]!).filter(Boolean), expectedValue, handDistribution }
}

export function historyEntry(handNumber: number, over: Partial<HandHistoryEntry> = {}): HandHistoryEntry {
  const dealt = cards('As Kh 7d 4c 9s')
  return {
    handNumber,
    payTableId: 'job-9-6',
    dealtCards: dealt,
    finalCards: cards('As Ah 3d 8c Ts'),
    playerHeld: [0],
    optimalHeld: [0],
    playerEV: 0.47,
    optimalEV: 0.47,
    mistakeCost: 0,
    analyzed: true,
    wasMistake: false,
    hinted: true,
    handResult: null,
    payout: 0,
    bet: 5,
    feature: 'none',
    multiplier: 1,
    balanceAfter: 100 - handNumber * 5,
    ...over
  }
}
