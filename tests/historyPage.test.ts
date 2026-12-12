// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import HistoryPage from '../app/pages/history.vue'
import { useGameStore } from '../app/stores/game'
import { installNuxtGlobals, uiStubs, historyEntry } from './helpers/nuxtGlobals'

const stubs = { ...uiStubs, AppFooter: true, PersonaComparison: { template: '<div data-test="personas" />' } }

beforeEach(() => installNuxtGlobals())

/** Three hands: a loss, a mistake that still won two pair, and a full house. */
function seedSession() {
  const game = useGameStore()
  game.handHistory = [
    historyEntry(3, { payout: 45, handResult: 'Full House', balanceAfter: 140 }),
    historyEntry(2, { payout: 10, handResult: 'Two Pair', wasMistake: true, mistakeCost: 0.31, playerHeld: [0, 1], optimalHeld: [0], playerEV: 0.4, optimalEV: 0.65 }),
    historyEntry(1, { analyzed: false, playerHeld: [], optimalHeld: [] })
  ]
  game.stats = { handsPlayed: 3, handsWon: 2, totalWagered: 15, totalReturned: 55, totalMistakes: 1, totalEVLost: 0.31 }
  return game
}

describe('history page', () => {
  it('has an empty state before any hand', () => {
    const wrapper = mount(HistoryPage, { global: { stubs } })
    expect(wrapper.text()).toContain('No hands recorded yet.')
    expect(wrapper.text()).toContain('Play Your First Hand')
  })

  it('summarizes the session in dollars, net of the wager', () => {
    seedSession()
    const wrapper = mount(HistoryPage, { global: { stubs } })
    const text = wrapper.text()
    expect(text).toContain('Jacks or Better (9/6)')
    expect(text).toContain('+$10.00') // session result: 40 coins up at $0.25
    expect(text).toContain('366.7% return')
    // Biggest win is the full house net of its bet: (45 - 5) coins
    expect(text).toMatch(/\+\$10\.00\s*Biggest Win/)
    expect(text).toMatch(/-\$1\.25\s*Per-Hand Risk/)
    expect(text).toContain('Mistakes (1)')
    expect(text).toContain('$0.31 total')
    // Bot comparison only appears once a session has been ended
    expect(wrapper.find('[data-test="personas"]').exists()).toBe(false)
  })

  it('draws the profit trend one bar per hand, and at most 150 bars for a long session', async () => {
    const game = seedSession()
    const wrapper = mount(HistoryPage, { global: { stubs } })
    const bars = () => wrapper.findAll('.h-20 > div')
    expect(bars()).toHaveLength(3)
    // -1.25, then +0, then +10: the last bar is the tallest and green
    expect(bars()[0]!.classes()).toContain('bg-red-500/60')
    expect(bars()[2]!.attributes('style')).toContain('height: 100%')

    game.handHistory = Array.from({ length: 1000 }, (_, i) => historyEntry(1000 - i))
    await wrapper.vm.$nextTick()
    expect(bars()).toHaveLength(150)
    // The final bar is still the session's final running profit: 1000 losing hands
    expect(wrapper.text()).toContain('-$1250.00')
    expect(bars()[149]!.attributes('style')).toContain('height: 100%')
  })

  it('a mistake in the overview opens that hand in the Hands tab', async () => {
    seedSession()
    const wrapper = mount(HistoryPage, { global: { stubs } })
    await wrapper.find('.bg-red-900\\/10').trigger('click')

    const text = wrapper.text()
    expect(text).toContain('You Held')
    expect(text).toContain('EV: 0.4000')
    expect(text).toContain('EV: 0.6500')
    expect(text).toContain('Mistake cost')
    expect(text).toContain('$2.50 paid')
    // Listed oldest first
    expect(wrapper.findAll('.rounded-xl > button').map(b => b.text().slice(0, 2))).toEqual(['#1', '#2', '#3'])
  })

  it('an unanalyzed hand says so instead of claiming an optimal play', async () => {
    seedSession()
    const wrapper = mount(HistoryPage, { global: { stubs } })
    await wrapper.findAll('button').find(b => b.text().startsWith('hands'))!.trigger('click')
    await wrapper.findAll('.rounded-xl > button')[0]!.trigger('click')
    expect(wrapper.text()).toContain('(not analyzed)')
    expect(wrapper.text()).toContain('(drew 5 new)')
    expect(wrapper.text()).toContain('EV: —')

    // Clicking the open hand again collapses it
    await wrapper.findAll('.rounded-xl > button')[0]!.trigger('click')
    expect(wrapper.text()).not.toContain('(not analyzed)')
  })

  it('exports the whole session, mistakes and bot comparison included', async () => {
    const game = seedSession()
    game.personaResults = [
      { personaId: 'perfect-pat', personaName: 'Perfect Pat', totalPayout: 20, totalWagered: 15, returnPct: 133.33, handsPlayed: 3, handResults: [] }
    ]
    let exported = ''
    const OriginalBlob = globalThis.Blob
    vi.stubGlobal('Blob', class extends OriginalBlob {
      constructor(parts: BlobPart[], options?: BlobPropertyBag) {
        super(parts, options)
        exported = parts.join('')
      }
    })
    const createObjectURL = vi.fn(() => 'blob:x')
    const revokeObjectURL = vi.fn()
    Object.assign(URL, { createObjectURL, revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    const wrapper = mount(HistoryPage, { global: { stubs } })
    expect(wrapper.find('[data-test="personas"]').exists()).toBe(true)
    await wrapper.findAll('button').find(b => b.text() === 'Export Hand History')!.trigger('click')

    expect(click).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:x')
    expect(exported).toContain('Variant: Jacks or Better (9/6)')
    expect(exported).toContain('Hands: 3 | Won: 2 | Mistakes: 1')
    expect(exported.indexOf('Hand #1')).toBeLessThan(exported.indexOf('Hand #3'))
    expect(exported).toContain('Optimal: (not analyzed)')
    expect(exported).toContain('Result:  Full House | Payout: $11.25 | Net: +$10.00')
    expect(exported).toContain('** MISTAKE: cost $0.31 | Your EV: 0.4000 | Optimal EV: 0.6500')
    expect(exported).toContain('Perfect Pat      133.33%  Net: +$1.25')

    click.mockRestore()
    vi.unstubAllGlobals()
  })
})
