// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ControlBar from '../app/components/ControlBar.vue'
import ResultDisplay from '../app/components/ResultDisplay.vue'
import PayTableDisplay from '../app/components/PayTableDisplay.vue'
import CardHand from '../app/components/CardHand.vue'
import SingleCard from '../app/components/SingleCard.vue'
import GameMachine from '../app/components/GameMachine.vue'
import { useGameStore } from '../app/stores/game'
import { PAY_TABLES } from '../app/utils/payTables'
import { installNuxtGlobals, cards } from './helpers/nuxtGlobals'

vi.mock('~/utils/evAnalysisClient', () => ({
  analyzeHandAsync: vi.fn(() => new Promise(() => {}))
}))

beforeEach(() => {
  installNuxtGlobals()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('ControlBar', () => {
  it('deals, then offers DRAW, and is locked while cards are moving', async () => {
    const game = useGameStore()
    const wrapper = mount(ControlBar)
    const button = wrapper.find('.ctrl-btn--primary')
    expect(button.text()).toBe('DEAL')

    await button.trigger('click')
    expect(game.phase).toBe('dealing')
    expect(button.attributes('disabled')).toBeDefined()

    await vi.advanceTimersByTimeAsync(700)
    expect(button.text()).toBe('DRAW')
    expect(button.attributes('disabled')).toBeUndefined()
  })

  it('shows the bet in dollars', () => {
    const wrapper = mount(ControlBar)
    expect(wrapper.find('.control-bar__credits').text()).toContain('BET $1.25 (MAX)')
  })

  it('cannot deal without a full bet, and INSERT CREDITS adds 100', async () => {
    const game = useGameStore()
    game.goal = null
    game.credits = 4
    const wrapper = mount(ControlBar)
    expect(wrapper.find('.ctrl-btn--primary').attributes('disabled')).toBeDefined()

    await wrapper.find('.control-bar__insert button').trigger('click')

    expect(game.credits).toBe(104)
    expect(wrapper.find('.control-bar__insert').exists()).toBe(false)
    expect(wrapper.find('.ctrl-btn--primary').attributes('disabled')).toBeUndefined()
  })
})

describe('ResultDisplay', () => {
  it('is empty before a hand, names a win in dollars, and says No Win', async () => {
    const game = useGameStore()
    const wrapper = mount(ResultDisplay, { global: { stubs: { Transition: false } } })
    expect(wrapper.find('.result-display__text').exists()).toBe(false)

    game.phase = 'result'
    game.resultHandName = 'Full House'
    game.resultPayout = 45
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Full House')
    expect(wrapper.text()).toContain('$11.25')
    expect(wrapper.find('.result-display__text--win').exists()).toBe(true)

    game.resultHandName = 'Jacks or Better'
    game.resultPayout = 5
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Jacks or Better: your $1.25 back')
    expect(wrapper.find('.result-display__text--win').exists()).toBe(false)

    game.resultHandName = null
    game.resultPayout = 0
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toBe('No Win')
    expect(wrapper.find('.result-display__text--loss').exists()).toBe(true)
  })
})

describe('PayTableDisplay', () => {
  it('lists every hand of the pay table with its five-coin column active', () => {
    const wrapper = mount(PayTableDisplay)
    const rows = wrapper.findAll('.pay-table__row')
    expect(rows).toHaveLength(PAY_TABLES['job-9-6']!.hands.length)
    expect(rows[0]!.text()).toContain('Royal Flush')
    expect(rows[0]!.findAll('.pay-table__pay').map(c => c.text())).toEqual(['250', '500', '750', '1000', '4000'])
    expect(wrapper.findAll('.pay-table__pay--active-col')).toHaveLength(rows.length)
    expect(wrapper.text()).toContain('Return: 99.54%')
    expect(wrapper.text()).not.toContain('Player Advantage')
  })

  it('marks the winning row, flags a >100% table and flashes on a table change', async () => {
    const game = useGameStore()
    const wrapper = mount(PayTableDisplay)
    game.setPayTable('deuces-wild-full')
    game.winningRowIndex = 3
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.pay-table-wrapper--flash').exists()).toBe(true)
    const winner = wrapper.find('.pay-table__row--winner')
    expect(winner.text()).toContain('Five of a Kind')
    expect(winner.find('.pay-table__pay--winner').text()).toBe('75')
    expect(wrapper.text()).toContain('Player Advantage')

    await vi.advanceTimersByTimeAsync(500)
    expect(wrapper.find('.pay-table-wrapper--flash').exists()).toBe(false)
  })
})

describe('CardHand', () => {
  const mountHand = () => mount(CardHand, { attachTo: document.body, global: { components: { SingleCard } } })

  function dealtHand(text: string) {
    const game = useGameStore()
    game.hand = cards(text)
    game.faceDown = [false, false, false, false, false]
    game.phase = 'dealt'
    return game
  }

  it('shows five empty, disabled slots before the first deal', () => {
    const wrapper = mountHand()
    const slots = wrapper.findAll('button.card')
    expect(slots).toHaveLength(5)
    expect(slots.every(s => s.attributes('disabled') !== undefined)).toBe(true)
    expect(slots[0]!.attributes('aria-label')).toBe('Empty card slot')
    wrapper.unmount()
  })

  it('a card click and its HOLD button both toggle the hold', async () => {
    const game = dealtHand('As Kh 7d 4c 9s')
    const wrapper = mountHand()

    await wrapper.findAll('button.card')[1]!.trigger('click')
    expect(game.held).toEqual([false, true, false, false, false])
    expect(wrapper.findAll('button.card')[1]!.attributes('aria-label')).toBe('King of Hearts, held')
    expect(wrapper.findAll('.hold-btn')[1]!.text()).toBe('CANCEL')
    // The rest dim once something is held
    expect(wrapper.findAll('.card--dimmed')).toHaveLength(4)

    await wrapper.findAll('.hold-btn')[1]!.trigger('click')
    expect(game.held[1]).toBe(false)
    wrapper.unmount()
  })

  it('arrow keys move the focus between cards and wrap around', async () => {
    dealtHand('As Kh 7d 4c 9s')
    const wrapper = mountHand()
    const cardButtons = wrapper.findAll('button.card')
    ;(cardButtons[0]!.element as HTMLElement).focus()

    await cardButtons[0]!.trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cardButtons[1]!.element)
    await cardButtons[1]!.trigger('keydown', { key: 'ArrowLeft' })
    await cardButtons[0]!.trigger('keydown', { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(cardButtons[4]!.element)
    await cardButtons[4]!.trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(cardButtons[0]!.element)
    wrapper.unmount()
  })

  it('labels deuces as wild only on Deuces Wild', async () => {
    const game = dealtHand('2s Kh 7d 4c 9s')
    const wrapper = mountHand()
    expect(wrapper.find('.card__wild-label').exists()).toBe(false)

    game.phase = 'idle'
    game.setPayTable('deuces-wild-full')
    game.hand = cards('2s Kh 7d 4c 9s')
    game.phase = 'dealt'
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.card__wild-label')).toHaveLength(1)
    expect(wrapper.findAll('button.card')[0]!.attributes('aria-label')).toBe('Two of Spades, wild')
    wrapper.unmount()
  })
})

describe('GameMachine', () => {
  it('stacks pay table, extra bet, hand, result and controls', () => {
    const wrapper = mount(GameMachine, {
      global: { stubs: { PayTableDisplay: true, FeatureBar: true, CardHand: true, ResultDisplay: true, ControlBar: true } }
    })
    expect(wrapper.find('.machine').element.children).toHaveLength(5)
  })
})
