// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import MoneyBar from '../app/components/MoneyBar.vue'
import SessionEnding from '../app/components/SessionEnding.vue'
import IndexPage from '../app/pages/index.vue'
import { useTrophyWatch } from '../app/composables/useTrophyWatch'
import { useGameStore } from '../app/stores/game'
import { TROPHY_KEY, useTrophyStore } from '../app/stores/trophies'
import { PAY_TABLES } from '../app/utils/payTables'
import { GOAL_ODDS, goalOdds } from '../app/utils/sessionGoal'
import { longestCleanRun, TROPHIES } from '../app/utils/trophies'
import { historyEntry, installNuxtGlobals, uiStubs } from './helpers/nuxtGlobals'

vi.mock('~/utils/evAnalysisClient', () => ({ analyzeHandAsync: vi.fn(() => new Promise(() => {})) }))

const push = vi.fn()
beforeEach(() => {
  localStorage.clear()
  installNuxtGlobals({ useRouter: () => ({ push }) })
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

async function playHand() {
  const game = useGameStore()
  game.deal()
  await vi.advanceTimersByTimeAsync(700)
  game.draw()
  await vi.advanceTimersByTimeAsync(2000)
  expect(game.phase).toBe('result')
}
/** Leave the table as it stands after a hand, with this much on it. */
async function endHandWith(credits: number) {
  await playHand()
  useGameStore().credits = credits
}
const bar = () => mount(MoneyBar, { global: { components: { SessionEnding }, stubs: { ...uiStubs, PersonaComparison: true } } })
const at = (w: ReturnType<typeof bar>, id: string) => w.get(`[data-test="${id}"]`)

describe('a session with a goal', () => {
  it('starts with $25 and has no cash machine', () => {
    const game = useGameStore()
    expect([game.credits, game.goal]).toEqual([100, 150])
    game.credits = 0
    game.insertCredits()
    expect(game.credits).toBe(0)
    expect(game.broke).toBe(true)
  })

  it('practice can add credits, which do not count as winnings', () => {
    const game = useGameStore()
    game.setGoal(null)
    game.insertCredits()
    expect([game.credits, game.netCoins]).toEqual([200, 0])
  })

  it('cannot move the goal once a hand is out', () => {
    const game = useGameStore()
    game.deal()
    game.setGoal(125)
    expect(game.goal).toBe(150)
  })

  it('cashing out is final until a new session, which keeps the goal', async () => {
    const game = useGameStore()
    game.setGoal(200)
    game.cashOut()
    expect(game.cashedOut).toBe(false) // nothing played, nothing to cash
    await endHandWith(120)
    game.cashOut()
    expect(game.personaResults.length).toBeGreaterThan(0)
    game.dealOrDraw()
    expect(game.phase).toBe('result')
    game.resetSession()
    expect([game.cashedOut, game.credits, game.goal, game.canDeal]).toEqual([false, 100, 200, true])
  })

  it('cannot cash out in the middle of a hand', async () => {
    const game = useGameStore()
    await playHand()
    game.deal()
    game.cashOut()
    expect(game.cashedOut).toBe(false)
  })

  it('goes on at another machine: same money, and every hand knows where it was played', async () => {
    const game = useGameStore()
    await endHandWith(120)
    game.setPayTable('deuces-wild-full')
    expect([game.credits, game.bought, game.goal, game.stats.handsPlayed]).toEqual([120, 100, 150, 1])
    await playHand()
    expect(game.stats.handsPlayed).toBe(2)
    expect(game.tablesPlayed.map(t => t.id)).toEqual(['job-9-6', 'deuces-wild-full'])
    expect(game.handHistory.map(h => h.payTableId)).toEqual(['deuces-wild-full', 'job-9-6'])
    game.cashOut()
    expect(game.personaResults[0]!.handsPlayed).toBe(2)
  })

  it('another pay table after cashing out is a new session', async () => {
    const game = useGameStore()
    await endHandWith(120)
    game.cashOut()
    game.setPayTable('job-6-5')
    expect([game.cashedOut, game.credits, game.stats.handsPlayed]).toEqual([false, 100, 0])
  })
})

describe('the money bar', () => {
  it('shows the bet leaving at once, and the way out only between hands', async () => {
    const game = useGameStore()
    const w = bar()
    expect(at(w, 'money').text()).toBe('$25.00')
    expect(at(w, 'money-net').text()).toBe('Even')
    game.deal()
    await w.vm.$nextTick()
    expect(at(w, 'money').text()).toBe('$23.75')
    expect(at(w, 'money-net').text()).toBe('Down $1.25')
    expect(at(w, 'cash-out').attributes('disabled')).toBeDefined()
  })

  it('rolls up to a win, announces the goal and offers the money', async () => {
    const w = bar()
    await endHandWith(160)
    await vi.advanceTimersByTimeAsync(1000)
    expect(at(w, 'money').text()).toBe('$40.00')
    expect(at(w, 'money-goal').text()).toBe('You made it!')
    await at(w, 'cash-out-now').trigger('click')
    expect(w.get('[role="dialog"]').text()).toContain('You made it!')
    expect(at(w, 'ending-money').text()).toBe('$40.00')
    expect(at(w, 'ending-net').text()).toBe('$15.00 ahead')
  })

  it('asks once before cashing out early, and tells you what you had', async () => {
    const game = useGameStore()
    const w = bar()
    await endHandWith(90)
    game.handHistory = [historyEntry(2, { balanceAfter: 90 }), historyEntry(1, { balanceAfter: 145 })]
    game.stats.handsPlayed = 2
    await w.vm.$nextTick()
    await at(w, 'cash-out').trigger('click')
    expect(game.cashedOut).toBe(false)
    await at(w, 'cash-out-now').trigger('click')
    expect(game.cashedOut).toBe(true)
    expect(at(w, 'ending-net').text()).toBe('$2.50 behind')
    expect(at(w, 'ending-peak').text()).toContain('$36.25 after hand 1 of 2')
    await at(w, 'ending-again').trigger('click')
    expect(game.credits).toBe(100)
    expect(w.find('[role="dialog"]').exists()).toBe(false)
  })

  it('says so when the money is gone', async () => {
    const w = bar()
    await endHandWith(0)
    await w.vm.$nextTick()
    expect(at(w, 'money-goal').text()).toBe('The money\'s gone')
    expect(at(w, 'cash-out-now').text()).toBe('Results')
  })
})

describe('choosing a goal', () => {
  it('has odds for every pay table, longer for a higher goal', () => {
    expect(Object.keys(GOAL_ODDS).sort()).toEqual(Object.keys(PAY_TABLES).sort())
    for (const [a, b, c] of Object.values(GOAL_ODDS)) expect(a > b && b > c).toBe(true)
    expect(goalOdds('job-9-6', 150)).toBe(51)
  })

  it('sets the goal for the session it starts, not the one under way', async () => {
    const game = useGameStore()
    const w = mount(IndexPage, { global: { stubs: { ...uiStubs, RulesModal: true } } })
    expect(at(w as never, 'goal-note').text()).toContain('51 in 100')
    await w.get('[data-test="goal-200"]').trigger('click')
    expect(game.goal).toBe(150)
    await w.findAll('button').find(b => b.text() === 'Play Now')!.trigger('click')
    expect(game.goal).toBe(200)
    await w.get('[data-test="goal-none"]').trigger('click')
    expect(at(w as never, 'goal-note').text()).toContain('add credits')
  })
})

describe('trophies', () => {
  const watching = () => mount(defineComponent({ setup: () => useTrophyWatch(), template: '<i />' }))

  it('counts clean runs, and with hints on they are not your own', () => {
    const h = [historyEntry(5), historyEntry(4, { hinted: false }), historyEntry(3, { hinted: false }), historyEntry(2, { wasMistake: true }), historyEntry(1, { analyzed: false })]
    expect([longestCleanRun(h, false), longestCleanRun(h, true)]).toEqual([3, 2])
  })

  it('come from play, and survive a new session and a reload', async () => {
    const game = useGameStore()
    const trophies = useTrophyStore()
    watching()
    await playHand()
    expect(trophies.earned).toContain('first-hand')
    game.credits = 101
    game.cashOut()
    await flushPromises()
    expect(trophies.earned).toEqual(expect.arrayContaining(['session', 'ahead']))
    game.resetSession()
    expect(JSON.parse(localStorage.getItem(TROPHY_KEY)!).earned).toEqual(trophies.earned)
  })

  it('know when the optimal play was peeked at', async () => {
    const game = useGameStore()
    game.showHints = false
    await playHand()
    game.deal()
    game.showHints = true
    game.showHints = false
    await vi.advanceTimersByTimeAsync(700)
    game.draw()
    await vi.advanceTimersByTimeAsync(2000)
    expect(game.handHistory.map(h => h.hinted)).toEqual([true, false])
  })

  it('reward a clean run once the hands are graded', async () => {
    const game = useGameStore()
    const trophies = useTrophyStore()
    watching()
    game.handHistory = Array.from({ length: 50 }, (_, i) => historyEntry(50 - i, { hinted: false, analyzed: i > 0 }))
    await flushPromises()
    expect(trophies.earned).toEqual(['clean', 'solo'])
    game.handHistory[0]!.analyzed = true
    await flushPromises()
    expect(trophies.earned).toContain('expert')
  })

  it('has one for every game, one for shopping around, and a last one for the lot', () => {
    const trophies = useTrophyStore()
    trophies.played('job-9-6')
    trophies.played('job-9-6')
    expect(trophies.earned).toEqual([])
    trophies.played('job-6-5')
    expect(trophies.earned).toEqual(['shop'])
    for (const id of Object.keys(PAY_TABLES)) trophies.played(id)
    expect(trophies.earned).toContain('tour')
    for (const t of TROPHIES) if (t.id !== 'legend') trophies.earn(t.id)
    expect(trophies.earned).toHaveLength(TROPHIES.length)
  })

  it('ignores a damaged save', () => {
    localStorage.setItem(TROPHY_KEY, '{"earned":["story","made-up"],"tables":7}')
    installNuxtGlobals()
    const t = useTrophyStore()
    expect([t.earned, t.tables]).toEqual([['story'], []])
  })
})

describe('two tabs open', () => {
  it('neither drops the trophies of the other', () => {
    const here = useTrophyStore()
    localStorage.setItem('vp-trophies', JSON.stringify({ tables: [], earned: [TROPHIES[1]!.id] }))
    here.earn(TROPHIES[0]!.id)
    expect(JSON.parse(localStorage.getItem('vp-trophies')!).earned).toHaveLength(2)
    expect(here.waiting).toEqual([TROPHIES[0]!.id])
  })
})
