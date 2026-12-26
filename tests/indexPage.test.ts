// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import IndexPage from '../app/pages/index.vue'
import { useGameStore } from '../app/stores/game'

const push = vi.fn()

const stubs = {
  RulesModal: true,
  UButton: { template: '<button><slot /></button>' },
  UModal: {
    props: ['open'],
    template: '<div v-if="open" role="dialog"><slot name="body" /></div>'
  }
}

beforeEach(() => {
  const g = globalThis as Record<string, unknown>
  Object.assign(g, { computed, ref, useGameStore, useRouter: () => ({ push }) })
  setActivePinia(createPinia())
  push.mockClear()
})

const playNow = (wrapper: ReturnType<typeof mount>, n: number) =>
  wrapper.findAll('button').filter(b => b.text() === 'Play Now')[n]!

describe('home page — starting a game', () => {
  it('starts straight away when no session is in progress', async () => {
    const game = useGameStore()
    const wrapper = mount(IndexPage, { global: { stubs } })
    expect(wrapper.find('[data-test="resume-banner"]').exists()).toBe(false)

    // Deuces Wild is the fourth variant card
    await playNow(wrapper, 3).trigger('click')

    expect(game.payTableId).toBe('deuces-wild-full')
    expect(push).toHaveBeenCalledWith('/game')
  })

  it('offers Resume and asks before replacing a session in progress', async () => {
    const game = useGameStore()
    game.stats.handsPlayed = 7
    game.credits = 60
    const wrapper = mount(IndexPage, { global: { stubs } })
    expect(wrapper.find('[data-test="resume-banner"]').text()).toContain('7 hands played')

    await playNow(wrapper, 3).trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
    expect(game.stats.handsPlayed).toBe(7)
    expect(push).not.toHaveBeenCalled()

    // Cancel: nothing changes
    await wrapper.findAll('[role="dialog"] button').find(b => b.text() === 'Cancel')!.trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(game.stats.handsPlayed).toBe(7)
    expect(game.payTableId).toBe('job-9-6')

    // Start over: reset, switch, navigate
    await playNow(wrapper, 3).trigger('click')
    await wrapper.find('[data-test="confirm-new-session"]').trigger('click')
    expect(game.stats.handsPlayed).toBe(0)
    expect(game.credits).toBe(100)
    expect(game.payTableId).toBe('deuces-wild-full')
    expect(push).toHaveBeenCalledWith('/game')
  })

  it('takes the money to the machine picked, with the goal and the hands so far', async () => {
    const game = useGameStore()
    game.setGoal(200)
    game.stats.handsPlayed = 7
    game.credits = 130
    const wrapper = mount(IndexPage, { global: { stubs } })
    await playNow(wrapper, 3).trigger('click')
    const take = wrapper.get('[data-test="take-money"]')
    expect(take.text()).toBe('Take my $32.50 there')
    await take.trigger('click')
    expect([game.payTableId, game.credits, game.goal, game.stats.handsPlayed]).toEqual(['deuces-wild-full', 130, 200, 7])
    expect(push).toHaveBeenCalledWith('/game')
  })

  it('offers no money to take when it is gone, or while a bet is riding', async () => {
    const game = useGameStore()
    game.stats.handsPlayed = 7
    game.credits = 2
    const wrapper = mount(IndexPage, { global: { stubs } })
    await playNow(wrapper, 3).trigger('click')
    expect(wrapper.find('[data-test="take-money"]').exists()).toBe(false)

    game.credits = 60
    game.phase = 'dealt'
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="take-money"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="hand-out"]').text()).toContain('hand in play')
  })

  it('a denomination change asks first mid-session and applies at once otherwise', async () => {
    const game = useGameStore()
    const wrapper = mount(IndexPage, { global: { stubs } })
    const dollar = () => wrapper.findAll('button').find(b => b.text() === '$1.00')!

    await dollar().trigger('click')
    expect(game.denomination).toBe(1)

    game.stats.handsPlayed = 2
    await wrapper.vm.$nextTick()
    const quarter = wrapper.findAll('button').find(b => b.text() === '$0.25')!
    await quarter.trigger('click')
    expect(game.denomination).toBe(1)
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)

    await wrapper.find('[data-test="confirm-new-session"]').trigger('click')
    expect(game.denomination).toBe(0.25)
    expect(game.stats.handsPlayed).toBe(0)
  })

  it('picking a pay table and pressing PLAY starts that table', async () => {
    const game = useGameStore()
    const wrapper = mount(IndexPage, { global: { stubs } })
    const eightFive = wrapper.findAll('button').find(b => b.text().startsWith('8/5'))!
    await eightFive.trigger('click')
    const play = wrapper.findAll('button').find(b => b.text().startsWith('PLAY'))!
    expect(play.text()).toContain('8/5')
    await play.trigger('click')
    expect(game.payTableId).toBe('job-8-5')
  })
})
