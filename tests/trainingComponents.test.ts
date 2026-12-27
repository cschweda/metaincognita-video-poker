// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import TrainingCurrentSelection from '../app/components/training/TrainingCurrentSelection.vue'
import TrainingHandHistoryList from '../app/components/training/TrainingHandHistoryList.vue'
import TrainingHandRecap from '../app/components/training/TrainingHandRecap.vue'
import TrainingOptimalPlay from '../app/components/training/TrainingOptimalPlay.vue'
import TrainingResultBanner from '../app/components/training/TrainingResultBanner.vue'
import TrainingSessionStats from '../app/components/training/TrainingSessionStats.vue'
import PersonaComparison from '../app/components/PersonaComparison.vue'
import BankrollSparkline from '../app/components/BankrollSparkline.vue'
import StatRow from '../app/components/StatRow.vue'
import AnalysisStatus from '../app/components/AnalysisStatus.vue'
import RulesModal from '../app/components/RulesModal.vue'
import { useGameStore } from '../app/stores/game'
import { useAnalysisStore } from '../app/stores/analysis'
import { VARIANT_RULES } from '../app/utils/variantRules'
import { installNuxtGlobals, uiStubs, cards, hold, historyEntry } from './helpers/nuxtGlobals'

beforeEach(() => installNuxtGlobals())

const global = { stubs: uiStubs }
const DEALT = cards('7d 7c Ks 4h 9s')

/** A dealt hand whose analysis has landed: the pair is best, pair + king second. */
function analyzedHand() {
  const game = useGameStore()
  game.hand = DEALT
  game.phase = 'dealt'
  game.allHoldOptions = [
    hold([0, 1], 0.8237, DEALT, { 'Nothing': 0.713, 'Two Pair': 0.16, 'Three of a Kind': 0.127 }),
    hold([0, 1, 2], 0.6, DEALT, { 'Nothing': 0.8, 'Two Pair': 0.2 }),
    hold([], 0.3, DEALT, { Nothing: 1 })
  ]
  game.optimalPlay = game.allHoldOptions[0]!
  return game
}

describe('TrainingOptimalPlay', () => {
  it('names the hold, its EV and the reason', () => {
    analyzedHand()
    const wrapper = mount(TrainingOptimalPlay)
    expect(wrapper.find('.top-description').text()).toBe('Hold the pair of Sevens')
    expect(wrapper.find('.top-ev').text()).toBe('EV: 0.8237')
    expect(wrapper.find('.top-reason').text()).toContain('16.0% chance of Two Pair')
  })
})

describe('TrainingCurrentSelection', () => {
  it('follows the live selection: EV, gap to optimal, and a constant-height outcome list', async () => {
    const game = analyzedHand()
    const wrapper = mount(TrainingCurrentSelection)
    // Nothing held is itself one of the 32 options
    expect(wrapper.find('.tcs-hold__cards').text()).toBe('Discard all')
    expect(wrapper.find('.tcs-hold__delta--sub').text()).toBe('-0.5237 vs optimal')
    const rowCount = wrapper.findAll('.tcs-dist__row').length
    expect(rowCount).toBe(game.payTable.hands.length + 1)

    game.held = [true, true, false, false, false]
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.tcs-hold__cards').text()).toBe('7♦ 7♣')
    expect(wrapper.find('.tcs-hold__delta--optimal').exists()).toBe(true)
    expect(wrapper.findAll('.tcs-dist__row')).toHaveLength(rowCount)
    expect(wrapper.text()).toContain('16.0%')
  })

  it('has an empty state when the selection has no analysis', () => {
    const game = useGameStore()
    game.phase = 'dealt'
    const wrapper = mount(TrainingCurrentSelection)
    expect(wrapper.find('.tcs-empty').exists()).toBe(true)
  })
})

describe('TrainingResultBanner', () => {
  it('reports a win with its net and a loss with the wager', async () => {
    const game = useGameStore()
    game.resultHandName = 'Two Pair'
    game.resultPayout = 10
    const wrapper = mount(TrainingResultBanner)
    expect(wrapper.find('.trb--win').exists()).toBe(true)
    expect(wrapper.text()).toContain('Won $2.50')
    expect(wrapper.text()).toContain('(net +$1.25)')

    game.resultHandName = 'Jacks or Better'
    game.resultPayout = 5
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.trb--even').text()).toContain('Your $1.25 back')

    game.resultHandName = null
    game.resultPayout = 0
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.trb--loss').exists()).toBe(true)
    expect(wrapper.text()).toContain('No Win')
    expect(wrapper.text()).toContain('Lost $1.25')
  })
})

describe('TrainingSessionStats', () => {
  it('shows hands, mistakes, EV lost and return', () => {
    const game = useGameStore()
    game.stats = { handsPlayed: 40, handsWon: 18, totalWagered: 200, totalReturned: 190, totalMistakes: 3, totalEVLost: 0.42 }
    const wrapper = mount(TrainingSessionStats)
    expect(wrapper.findAll('.tss-stat__value').map(v => v.text())).toEqual(['40', '3', '$0.42', '95.0%'])
    expect(wrapper.findAll('.tss-stat__value--bad')).toHaveLength(2)
  })
})

describe('TrainingHandRecap', () => {
  function recap(over = {}) {
    const game = analyzedHand()
    game.phase = 'result'
    game.handHistory = [historyEntry(1, {
      dealtCards: DEALT, playerHeld: [0, 1, 2], optimalHeld: [0, 1],
      playerEV: 0.6, optimalEV: 0.8237, mistakeCost: 0.28, wasMistake: true, ...over
    })]
    return game
  }

  it('renders nothing without a hand', () => {
    expect(mount(TrainingHandRecap).find('.thr').exists()).toBe(false)
  })

  it('walks through a mistake: held, optimal, cost and rank', () => {
    const game = recap()
    game.playerAnalysis = game.allHoldOptions[1]!
    game.wasOptimal = false
    game.lastMistakeCost = 0.28
    const wrapper = mount(TrainingHandRecap)
    expect(wrapper.find('.thr__step--optimal').text()).toContain('7♦  7♣')
    expect(wrapper.find('.thr__step--optimal').text()).toContain('EV: 0.8237')
    expect(wrapper.find('.thr-mistake-cost').text()).toContain('$0.28')
    expect(wrapper.find('.thr-rank').text()).toBe('(your play ranked #2 of 32)')
    expect(wrapper.find('.thr-verdict--mistake').text()).toBe('MISTAKE')
  })

  it('an optimal play gets the verdict and no optimal step', () => {
    const game = recap({ playerHeld: [0, 1], playerEV: 0.8237, mistakeCost: 0, wasMistake: false, payout: 10, handResult: 'Two Pair' })
    game.playerAnalysis = game.allHoldOptions[0]!
    const wrapper = mount(TrainingHandRecap)
    expect(wrapper.find('.thr__step--optimal').exists()).toBe(false)
    expect(wrapper.find('.thr-verdict--correct').text()).toBe('OPTIMAL PLAY')
    expect(wrapper.find('.thr__result--win').text()).toContain('paid $2.50')
  })

  it('claims no verdict while the analysis is pending, and says when it failed', async () => {
    const game = recap({ analyzed: false, playerHeld: [] })
    const wrapper = mount(TrainingHandRecap)
    expect(wrapper.find('.thr-verdict--pending').text()).toBe('EVALUATING…')
    expect(wrapper.text()).toContain('Nothing (drew 5 new cards)')
    expect(wrapper.text()).toContain('EV: —')

    game.analysisError = true
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.thr-verdict--pending').text()).toBe('ANALYSIS UNAVAILABLE')
  })
})

describe('TrainingHandHistoryList', () => {
  it('lists hands newest first with net result and the optimal play for mistakes', () => {
    const game = useGameStore()
    game.handHistory = [
      historyEntry(2, { playerHeld: [], optimalHeld: [0, 1], wasMistake: true, mistakeCost: 0.003 }),
      historyEntry(1, { payout: 10, handResult: 'Two Pair' })
    ]
    const wrapper = mount(TrainingHandHistoryList)
    const entries = wrapper.findAll('.thl-entry')
    expect(entries).toHaveLength(2)
    expect(entries[0]!.classes()).toContain('thl-entry--mistake')
    expect(entries[0]!.text()).toContain('Held: nothing')
    expect(entries[0]!.find('.thl-mistake').text()).toContain('Optimal: A♠ K♥')
    expect(entries[0]!.find('.thl-mistake').text()).toContain('Cost: <$0.01')
    expect(entries[0]!.find('.thl-payout--loss').text()).toBe('-$1.25')
    expect(entries[1]!.text()).toContain('Two Pair')
    expect(entries[1]!.find('.thl-payout').text()).toBe('+$1.25')
    expect(wrapper.find('.thl-more').exists()).toBe(false)
  })

  it('renders only the latest 100 and says how many are hidden', () => {
    const game = useGameStore()
    game.handHistory = Array.from({ length: 101 }, (_, i) => historyEntry(101 - i))
    const wrapper = mount(TrainingHandHistoryList)
    expect(wrapper.findAll('.thl-entry')).toHaveLength(100)
    expect(wrapper.find('.thl-more').text()).toContain('1 earlier hand not shown')
  })
})

describe('PersonaComparison', () => {
  it('puts You first, then each bot with return and net in dollars', () => {
    const game = useGameStore()
    game.stats = { handsPlayed: 10, handsWon: 4, totalWagered: 50, totalReturned: 40, totalMistakes: 0, totalEVLost: 0 }
    game.personaResults = [
      { personaId: 'perfect-pat', personaName: 'Perfect Pat', totalPayout: 55, totalWagered: 50, returnPct: 110, handsPlayed: 10, handResults: [] },
      { personaId: 'gut-feel-gary', personaName: 'Gut-Feel Gary', totalPayout: 30, totalWagered: 50, returnPct: 60, handsPlayed: 10, handResults: [] }
    ]
    const wrapper = mount(PersonaComparison, { props: { showIntro: true, showNote: true, compact: true } })
    const rows = wrapper.findAll('.rounded-lg')
    expect(rows.map(r => r.find('.font-semibold').text())).toEqual(['You', 'Perfect Pat', 'Gut-Feel Gary'])
    expect(rows[0]!.text()).toContain('80.00%')
    expect(rows[0]!.text()).toContain('-$2.50')
    expect(rows[1]!.text()).toContain('Brute-force optimal')
    expect(rows[1]!.text()).toContain('+$1.25')
    expect(wrapper.text()).toContain('Your 10 dealt hands replayed')
    expect(wrapper.text()).toContain('EV Lost is the cost of your mistakes')
  })

  it('omits intro and note by default', () => {
    const wrapper = mount(PersonaComparison)
    expect(wrapper.findAll('p')).toHaveLength(0)
  })
})

describe('BankrollSparkline', () => {
  it('needs two hands, then plots the real balance with one labelled dot per hand', async () => {
    const game = useGameStore()
    game.handHistory = [historyEntry(1)]
    const wrapper = mount(BankrollSparkline, { global })
    expect(wrapper.find('.bp-sparkline').exists()).toBe(false)

    game.handHistory = [
      historyEntry(2, { payout: 45, handResult: 'Full House', balanceAfter: 135 }),
      historyEntry(1, { balanceAfter: 95 })
    ]
    game.stats.totalWagered = 10
    game.stats.totalReturned = 45
    await wrapper.vm.$nextTick()

    const dots = wrapper.findAll('.bp-sparkline__dot')
    expect(dots.map(d => d.attributes('aria-label'))).toEqual([
      'Start: $25.00',
      '#1: No Win -$1.25 → $23.75',
      '#2: Full House +$10.00 → $33.75'
    ])
    expect(dots[2]!.classes()).toContain('bp-sparkline__dot--win')
    expect(wrapper.find('polyline').attributes('stroke')).toBe('var(--vp-win)')
    // Lowest balance sits on the floor of the chart, highest at the top
    expect(wrapper.find('polyline').attributes('points')).toBe('0.0,35.0 120.0,40.0 240.0,0.0')
  })

  it('caps the focusable dots at the latest 40 hands', () => {
    const game = useGameStore()
    game.handHistory = Array.from({ length: 60 }, (_, i) => historyEntry(60 - i))
    const wrapper = mount(BankrollSparkline, { global })
    expect(wrapper.findAll('.bp-sparkline__dot')).toHaveLength(40)
  })
})

describe('StatRow', () => {
  it('is a button whose label carries the value and the explanation', () => {
    const wrapper = mount(StatRow, { props: { label: 'Net', value: '+$1.25', tooltip: 'Returned minus wagered.', valueClass: 'good' }, global })
    const button = wrapper.find('button')
    expect(button.text().replace(/\s+/g, ' ')).toMatch(/^Net ?\+\$1\.25 ?\. Returned minus wagered\.$/)
    expect(wrapper.find('.stat-row__value').classes()).toContain('good')
  })
})

describe('AnalysisStatus', () => {
  it('is hidden when idle, shows progress while running and Ready when done', async () => {
    const store = useAnalysisStore()
    const wrapper = mount(AnalysisStatus, { global })
    expect(wrapper.find('a').exists()).toBe(false)

    store.status = 'running'
    store.runProgress = 42
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toBe('Analysis 42%')

    store.status = 'done'
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toBe('Analysis Ready')
    expect(wrapper.find('a').attributes('href')).toBe('/analysis')
  })
})

describe('RulesModal', () => {
  it('renders every section of a variant\'s rules', () => {
    const wrapper = mount(RulesModal, { props: { variant: 'Jacks or Better', open: true }, global })
    const rules = VARIANT_RULES['Jacks or Better']!
    expect(wrapper.find('h2').text()).toBe('Jacks or Better — Rules & Strategy')
    expect(wrapper.findAll('.rules-rankings li')).toHaveLength(rules.handRankings.length)
    expect(wrapper.text()).toContain(rules.payTableVariants![1]!.name)
    expect(wrapper.text()).toContain(rules.strategyNotes[0]!)
    expect(wrapper.text()).toContain(rules.strategyDifferences[0]!)
    expect(wrapper.text()).toContain(rules.payTableTip)
  })

  it('falls back to a plain title for an unknown variant', () => {
    const wrapper = mount(RulesModal, { props: { variant: 'Nope', open: true }, global })
    expect(wrapper.find('h2').text()).toBe('Rules')
    expect(wrapper.find('.rules-body').exists()).toBe(false)
  })
})
