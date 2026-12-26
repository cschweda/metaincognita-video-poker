// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import GameMachine from '../app/components/GameMachine.vue'
import { useSkin } from '../app/composables/useSkin'
import { useGameStore } from '../app/stores/game'
import { play } from '../app/utils/casinoAudio'
import { cards, installNuxtGlobals } from './helpers/nuxtGlobals'

vi.mock('~/utils/evAnalysisClient', () => ({
  analyzeHandAsync: vi.fn(() => new Promise(() => {}))
}))
vi.mock('../app/utils/casinoAudio', () => ({ play: vi.fn() }))

const heard = () => vi.mocked(play).mock.calls.map(c => c[0])
const stubs = { PayTableDisplay: true, CardHand: true, ResultDisplay: true, ControlBar: true }
let wrapper: VueWrapper

/** Deal, then swap in a known hand and stand pat on it. */
async function playPat(hand: string) {
  const game = useGameStore()
  game.deal()
  await vi.advanceTimersByTimeAsync(700)
  game.hand = cards(hand)
  game.held = [true, true, true, true, true]
  await wrapper.vm.$nextTick()
  vi.mocked(play).mockClear()
  game.draw()
  await vi.advanceTimersByTimeAsync(790)
  expect(heard(), 'nothing before the result shows').toEqual([])
  await vi.advanceTimersByTimeAsync(1000)
  expect(game.phase).toBe('result')
}

describe('machine sounds', () => {
  beforeEach(() => {
    useSkin().setSkin('classic')
    installNuxtGlobals()
    vi.useFakeTimers()
    wrapper = mount(GameMachine, { global: { stubs } })
    vi.mocked(play).mockClear()
  })
  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  it('coins go in, then one card at a time as each turns up', async () => {
    const game = useGameStore()
    game.deal()
    await wrapper.vm.$nextTick()
    expect(vi.mocked(play).mock.calls).toEqual([['coins', 5]])
    await vi.advanceTimersByTimeAsync(100)
    expect(heard()).toEqual(['coins', 'card'])
    await vi.advanceTimersByTimeAsync(600)
    expect(heard()).toEqual(['coins', 'card', 'card', 'card', 'card', 'card'])
  })

  it('a hold and its cancel click; the draw turns the rest over and deals only those', async () => {
    const game = useGameStore()
    game.deal()
    await vi.advanceTimersByTimeAsync(700)
    vi.mocked(play).mockClear()
    for (const i of [0, 1, 1, 2]) {
      game.toggleHold(i)
      await wrapper.vm.$nextTick()
    }
    expect(heard()).toEqual(['click', 'click', 'click', 'click'])
    vi.mocked(play).mockClear()
    game.draw()
    await wrapper.vm.$nextTick()
    expect(heard()).toEqual(['flip'])
    await vi.advanceTimersByTimeAsync(2000)
    expect(heard().filter(c => c === 'card')).toHaveLength(3)
  })

  it.each([
    ['a losing hand', '2s 5h 7d 9c Js', [['lose']]],
    ['jacks, which only return the bet', 'Js Jh 7d 9c 2s', [['coins', 5], ['push']]],
    ['two pair', 'Js Jh 7d 7c 2s', [['coins', 10], ['win']]],
    ['a full house', 'Js Jh Jd 7c 7s', [['coins', 45], ['win']]],
    ['four of a kind', 'Js Jh Jd Jc 7s', [['coins', 125], ['bigWin']]],
    ['a straight flush', '5h 6h 7h 8h 9h', [['coins', 250], ['bigWin']]]
  ])('%s', async (_name, hand, expected) => {
    await playPat(hand)
    expect(vi.mocked(play).mock.calls).toEqual(expected)
  })

  it('knows four of a kind by the names each pay table gives it', async () => {
    useGameStore().setPayTable('ddb-9-6')
    await playPat('As Ah Ad Ac 3s')
    expect(heard()).toEqual(['coins', 'bigWin'])
  })

  it('credits put in sound like coins; a new game is silent', async () => {
    const game = useGameStore()
    await playPat('2s 5h 7d 9c Js')
    vi.mocked(play).mockClear()
    game.goal = null
    game.insertCredits()
    await wrapper.vm.$nextTick()
    expect(heard()).toEqual(['coins'])
    game.resetSession()
    await wrapper.vm.$nextTick()
    expect(heard()).toEqual(['coins'])
  })

  it('says nothing once the visitor has left the machine', async () => {
    useGameStore().deal()
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(700)
    expect(heard()).toEqual([])
    wrapper = mount(GameMachine, { global: { stubs } })
  })
})
