// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FeatureBar from '../app/components/FeatureBar.vue'
import ResultDisplay from '../app/components/ResultDisplay.vue'
import RulesModal from '../app/components/RulesModal.vue'
import IndexPage from '../app/pages/index.vue'
import { useGameStore } from '../app/stores/game'
import type { Card } from '../app/utils/cards'
import { replayHandsThroughPersona } from '../app/utils/botPersonas'
import { classifyForPayTable } from '../app/utils/classify'
import { averageMultiplier, drawMultiplier, EXACT, FEATURES, featureReturn, per100Hands, tickets } from '../app/utils/multipliers'
import type { FeatureId } from '../app/utils/multipliers'
import { getPayForHand, PAY_TABLES } from '../app/utils/payTables'
import { makeRng, prngInt } from '../app/utils/prng'
import { goalOdds, HEAD_START_ODDS, LUCKY_DIP_ODDS } from '../app/utils/sessionGoal'
import { shuffle, createDeck } from '../app/utils/cards'
import { fastOptimalHold } from '../app/utils/strategyLookup'
import { cards, hold, installNuxtGlobals, uiStubs } from './helpers/nuxtGlobals'

const analyze = vi.hoisted(() => vi.fn())
vi.mock('~/utils/evAnalysisClient', () => ({ analyzeHandAsync: analyze }))
// The deal under test; the multiplier's own ticket still comes from the real bag
let deck: Card[] = []
vi.mock('~/utils/cards', async (original) => {
  const real = await original<typeof import('../app/utils/cards')>()
  return { ...real, shuffle: (d: Card[], r?: (n: number) => number) => r ? real.shuffle(d, r) : deck }
})

const filler = cards('2c 3h 8d 9c 4s')
beforeEach(() => {
  installNuxtGlobals({ useRouter: () => ({ push: vi.fn() }) })
  analyze.mockReset().mockReturnValue(new Promise(() => {}))
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

async function play(id: FeatureId, dealt: string, holds: number[], drawn: Card[] = filler) {
  const game = useGameStore()
  game.setFeature(id)
  deck = [...cards(dealt), ...drawn]
  game.deal()
  const before = game.multiplier
  await vi.advanceTimersByTimeAsync(700)
  const dealtMultiplier = game.multiplier
  holds.forEach(i => game.toggleHold(i))
  game.draw()
  await vi.advanceTimersByTimeAsync(2000)
  expect(game.phase).toBe('result')
  return { game, before, dealtMultiplier }
}

describe('the bags', () => {
  it('average what the rules say', () => {
    expect(tickets(FEATURES['head-start'])).toBe(1000)
    expect(averageMultiplier(FEATURES['head-start'])).toBe(3)
    expect(tickets(FEATURES['lucky-dip'])).toBe(100)
    expect(averageMultiplier(FEATURES['lucky-dip'])).toBeCloseTo(2.94)
  })
  it.each(Object.values(FEATURES))('$name gives each ticket its place', (f) => {
    const seen = new Map<number, number>()
    for (let i = 0; i < tickets(f); i++) {
      const m = drawMultiplier(f, () => i)
      seen.set(m, (seen.get(m) ?? 0) + 1)
    }
    expect([...seen]).toEqual(f.bag.map(x => [...x]))
  })
})

describe('the price', () => {
  it('follows from the exact sums', () => {
    expect(featureReturn('job-9-6', 'none')).toBe(99.54)
    expect(featureReturn('job-9-6', 'head-start')).toBe(96.27)
    expect(featureReturn('job-9-6', 'lucky-dip')).toBe(97.55)
    for (const [id, [all]] of Object.entries(EXACT)) expect(all * 100).toBeCloseTo(PAY_TABLES[id]!.returnPct, 1)
  })
  it('never beats the regular bet, on any machine', () => {
    for (const id of Object.keys(PAY_TABLES)) {
      for (const f of ['head-start', 'lucky-dip'] as const) expect(featureReturn(id, f)).toBeLessThan(featureReturn(id, 'none'))
    }
  })
  it('is said in money', () => {
    expect(per100Hands('job-9-6', 'none', 5) * 0.25).toBeCloseTo(-0.575)
    expect(per100Hands('job-9-6', 'head-start', 5) * 0.25).toBeCloseTo(-9.325)
  })
  it('has goal odds for every machine, falling as the goal rises', () => {
    for (const t of [HEAD_START_ODDS, LUCKY_DIP_ODDS]) {
      expect(Object.keys(t).sort()).toEqual(Object.keys(PAY_TABLES).sort())
      for (const [a, b, c] of Object.values(t)) expect(a > b && b > c).toBe(true)
    }
    expect(goalOdds('job-9-6', 150, 'head-start')).toBe(36)
  })
  it('agrees with 400,000 hands played by the strategy table', () => {
    vi.useRealTimers()
    const rng = makeRng(42)
    const int = (n: number) => prngInt(rng, n)
    const pt = PAY_TABLES['job-9-6']!
    let base = 0
    let head = 0
    let dip = 0
    const N = 400_000
    const full = createDeck()
    for (let i = 0; i < N; i++) {
      const d = shuffle(full, int)
      const dealt = d.slice(0, 5)
      const held = new Set(fastOptimalHold(dealt, pt))
      let k = 5
      const name = classifyForPayTable(dealt.map((c, j) => held.has(j) ? c : d[k++]!), pt)
      if (name === 'Nothing') continue
      // A royal is so rare that it would drown the sum; it is counted at its share
      const pay = name === 'Royal Flush' ? 0 : getPayForHand(pt, name, 5) / 5
      base += pay
      head += pay * (classifyForPayTable(dealt, pt) === 'Nothing' ? 1 : averageMultiplier(FEATURES['head-start']))
      dip += pay * averageMultiplier(FEATURES['lucky-dip'])
    }
    const royal = 800 / 40390.55
    expect(base / N + royal).toBeCloseTo(0.9954, 1)
    expect((head / N + royal) / 2).toBeGreaterThan(0.9527)
    expect((head / N + royal) / 2).toBeLessThan(0.9727)
    expect(dip / N / 3 + royal * 0.98).toBeGreaterThan(0.9655)
    expect(dip / N / 3 + royal * 0.98).toBeLessThan(0.9855)
  })
})

describe('Head Start', () => {
  it('shows its multiplier once the cards are up, and pays by it', async () => {
    const { game, before, dealtMultiplier } = await play('head-start', 'As Ah 7d 4c 9s', [0, 1])
    expect(before).toBeNull()
    expect(FEATURES['head-start'].bag.map(b => b[0])).toContain(dealtMultiplier)
    expect(game.resultPayout).toBe(5 * dealtMultiplier!)
    expect(game.credits).toBe(100 - 10 + 5 * dealtMultiplier!)
    expect(game.handHistory[0]).toMatchObject({ bet: 10, feature: 'head-start', multiplier: dealtMultiplier })
    expect(game.stats.totalWagered).toBe(10)
  })
  it('gives nothing to a hand that only wins on the draw', async () => {
    const { game, dealtMultiplier } = await play('head-start', 'As Kh 7d 4c 9s', [0], cards('Ad 3h 8d Tc 5s'))
    expect(dealtMultiplier).toBeNull()
    expect(game.resultPayout).toBe(5)
    expect(game.multiplier).toBeNull()
  })
  it('charges a mistake at what the hand would have paid', async () => {
    const dealt = cards('As Ah 7d 4c 9s')
    const options = Array.from({ length: 32 }, (_, m) => hold([0, 1, 2, 3, 4].filter(i => m >> i & 1), m === 3 ? 1.5 : m === 0 ? 0.3 : 0.1, dealt)).sort((a, b) => b.expectedValue - a.expectedValue)
    analyze.mockResolvedValue(options)
    const { game, dealtMultiplier } = await play('head-start', 'As Ah 7d 4c 9s', [])
    expect(game.lastMistakeCost).toBeCloseTo(1.2 * 1.25 * dealtMultiplier!)
  })
})

describe('a multiplied hand that misses', () => {
  it('says so plainly', async () => {
    const { game } = await play('head-start', 'As Ah 7d 4c 9s', [])
    expect(game.resultPayout).toBe(0)
    expect(mount(FeatureBar).get('[data-test=feature-line]').text()).toContain('nothing to multiply')
  })
})

describe('Lucky Dip', () => {
  it('says nothing until the hand has won', async () => {
    const { game, dealtMultiplier } = await play('lucky-dip', 'As Ah 7d 4c 9s', [0, 1])
    expect(dealtMultiplier).toBeNull()
    expect(game.multiplier).toBeGreaterThanOrEqual(2)
    expect(game.resultPayout).toBe(5 * game.multiplier!)
  })
  it('never tells a losing hand what it missed', async () => {
    const { game } = await play('lucky-dip', 'As Kh 7d 4c 9s', [])
    expect(game.resultPayout).toBe(0)
    expect(game.multiplier).toBeNull()
    expect(game.handHistory[0]!.multiplier).toBe(1)
    expect(game.credits).toBe(85)
  })
  it('does not call less than the bet a win', async () => {
    const { game } = await play('lucky-dip', 'As Ah 7d 4c 9s', [0, 1])
    game.resultPayout = 10
    const text = mount(ResultDisplay).text()
    expect(text).toBe('Jacks or Better: $2.50 back of $3.75')
  })
})

describe('betting', () => {
  it('is fixed while a hand is in play', async () => {
    const game = useGameStore()
    deck = [...cards('As Ah 7d 4c 9s'), ...filler]
    game.deal()
    game.setFeature('lucky-dip')
    expect(game.feature).toBe('none')
  })
  it('stops at the whole price, and says what still can be played', () => {
    const game = useGameStore()
    game.setFeature('lucky-dip')
    game.credits = 12
    expect(game.canDeal).toBe(false)
    expect(game.broke).toBe(false)
    expect(mount(FeatureBar).get('[data-test=feature-line]').text()).toBe('Lucky Dip needs $3.75 a hand. Regular play needs $1.25.')
    game.setFeature('none')
    expect(game.canDeal).toBe(true)
  })
  it('gives the other players the same bet and the same multiplier', () => {
    const r = replayHandsThroughPersona('perfect-pat', [
      { cards: cards('As Ah 7d 4c 9s'), remaining: filler, optimalHeld: [0, 1], bet: 10, multiplier: 5 },
      { cards: cards('As Ah 7d 4c 9s'), remaining: filler, optimalHeld: [0, 1] }
    ], PAY_TABLES['job-9-6']!, 5)
    expect(r.totalWagered).toBe(15)
    expect(r.totalPayout).toBe(30)
  })
})

describe('what the pages say', () => {
  it('setup prices the extra, and the odds follow it', async () => {
    const w = mount(IndexPage, { global: { stubs: { ...uiStubs, RulesModal: true } } })
    expect(w.get('[data-test=extra-note]').text()).toContain('Pays back 99.54%. Played perfectly, 100 hands cost $0.57 on average.')
    await w.get('[data-test=extra-head-start]').trigger('click')
    expect(w.get('[data-test=extra-note]').text()).toContain('Pays back 96.27%')
    expect(w.get('[data-test=goal-note]').text()).toContain('36 in 100')
    expect(w.get('[data-test=goal-note]').text()).toContain('with Head Start on every hand')
  })
  it('the rules list every ticket and say whose rules they are', () => {
    const w = mount(RulesModal, { props: { variant: 'Jacks or Better', open: true }, global: { stubs: uiStubs } })
    expect(w.get('[data-test=rules-extras]').text()).toContain('97.55%')
    expect(w.text()).toContain('×100 on 1')
    expect(w.text()).toContain('our own rules')
  })
})
