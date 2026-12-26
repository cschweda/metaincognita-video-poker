// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AppFooter from '../app/components/AppFooter.vue'
import StatsModal from '../app/components/StatsModal.vue'
import StoryModal from '../app/components/StoryModal.vue'
import { useGameStore } from '../app/stores/game'
import { GAME_STORIES } from '../app/utils/machineStory'
import { PAY_TABLES } from '../app/utils/payTables'
import { summarize } from '../app/utils/sessionStats'
import { historyEntry, installNuxtGlobals, uiStubs } from './helpers/nuxtGlobals'

function barOn(path: string) {
  installNuxtGlobals({ useRoute: () => ({ path }) })
  return mount(AppFooter, {
    global: { components: { StatsModal, StoryModal }, stubs: { ...uiStubs, AnalysisStatus: { template: '<span data-test="analysis-status" />' } } }
  })
}

describe('the bottom bar', () => {
  it.each(['/', '/game', '/history', '/analysis', '/trophies'])('has the same six on %s, and marks the page you are on', (path) => {
    const bar = barOn(path)
    expect(bar.findAll('a[href^="/"], button').map(e => e.text())).toEqual(['Game', 'History', 'Stats', 'Story', 'Lab', 'Trophies'])
    expect(bar.findAll('[aria-current="page"]').map(e => e.attributes('href'))).toEqual(path === '/' ? [] : [path])
  })

  it('leaves the analysis status off the Lab, which reports its own run', () => {
    expect(barOn('/analysis').find('[data-test="analysis-status"]').exists()).toBe(false)
    expect(barOn('/game').find('[data-test="analysis-status"]').exists()).toBe(true)
  })

  it('opens Stats: empty at first, then the session', async () => {
    const bar = barOn('/game')
    await bar.get('[data-test="open-stats"]').trigger('click')
    expect(bar.find('[data-test="stats-empty"]').exists()).toBe(true)
    const game = useGameStore()
    game.handHistory = [historyEntry(3), historyEntry(2, { payout: 5, handResult: 'Jacks or Better' }), historyEntry(1, { payout: 45, handResult: 'Full House' })]
    await bar.vm.$nextTick()
    expect(['won', 'lost', 'net'].map(id => bar.get(`[data-test="stats-${id}"]`).text())).toEqual(['+$10.00', '−$1.25', '+$8.75'])
    expect(bar.findAll('tbody tr').map(r => r.findAll('td').map(d => d.text()))).toEqual([['Full House', '1', '$11.25'], ['Jacks or Better', '1', '$1.25']])
  })

  it('opens the story of the game being played', async () => {
    const bar = barOn('/game')
    useGameStore().setPayTable('deuces-wild-full')
    await bar.get('[data-test="open-story"]').trigger('click')
    expect(bar.get('[role="dialog"]').text()).toContain('The story of Deuces Wild')
    expect(bar.text()).toContain(GAME_STORIES['Deuces Wild']!.idea)
  })
})

describe('what the bar shows', () => {
  beforeEach(() => installNuxtGlobals())

  it('has a story for every game', () => {
    expect(Object.keys(GAME_STORIES).sort()).toEqual([...new Set(Object.values(PAY_TABLES).map(t => t.variant))].sort())
  })

  it('adds up to the money that moved', () => {
    const s = summarize([0, 5, 10, 4000].map((payout, i) => historyEntry(i + 1, { payout })), 5, [])
    expect(s).toMatchObject({ hands: 4, won: 2, lost: 1, even: 1, wonCoins: 4000, lostCoins: 5, net: 3995 })
  })
})
