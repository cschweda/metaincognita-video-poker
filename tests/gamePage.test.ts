// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import GamePage from '../app/pages/game.vue'
import { useSkin } from '../app/composables/useSkin'
import { useGameStore } from '../app/stores/game'

vi.mock('~/utils/evAnalysisClient', () => ({
  analyzeHandAsync: vi.fn(() => new Promise(() => {}))
}))

const stubs = {
  BankrollPanel: true,
  GameMachine: true,
  TrainingPanel: { template: '<button class="side-toggle">toggle</button>' },
  RulesModal: true,
  UButton: { template: '<button><slot /></button>' },
  UModal: {
    props: ['open'],
    template: '<div v-if="open" role="dialog"><slot name="body" /></div>'
  },
  NuxtLink: { template: '<a><slot /></a>' }
}

let wrapper: VueWrapper

function key(k: string, target: EventTarget = document.body, init: KeyboardEventInit = {}) {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))
}

async function dealt() {
  const game = useGameStore()
  game.deal()
  await vi.advanceTimersByTimeAsync(700)
  expect(game.phase).toBe('dealt')
  return game
}

beforeEach(() => {
  useSkin().setSkin('classic')
  const g = globalThis as Record<string, unknown>
  Object.assign(g, { computed, ref, onMounted, onUnmounted, useGameStore })
  setActivePinia(createPinia())
  vi.useFakeTimers()
  wrapper = mount(GamePage, { attachTo: document.body, global: { stubs } })
})

afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
})

describe('game page — keyboard', () => {
  it('Space deals, then draws', async () => {
    const game = useGameStore()
    key(' ')
    expect(game.phase).toBe('dealing')
    await vi.advanceTimersByTimeAsync(700)
    key('Enter')
    expect(game.phase).toBe('drawing')
  })

  it('ignores a held (auto-repeating) key', () => {
    const game = useGameStore()
    key(' ', document.body, { repeat: true })
    expect(game.phase).toBe('idle')
  })

  it('1-5 toggle the hold on that card while a hand is dealt', async () => {
    const game = await dealt()
    key('1')
    key('4')
    expect(game.held).toEqual([true, false, false, true, false])
    key('1')
    expect(game.held).toEqual([false, false, false, true, false])
  })

  it('digits work with a button focused, but not with a modifier or in a dialog', async () => {
    const game = await dealt()
    const button = wrapper.find('.side-toggle').element
    key('2', button)
    expect(game.held[1]).toBe(true)

    key('3', document.body, { ctrlKey: true })
    expect(game.held[2]).toBe(false)

    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.appendChild(dialog)
    key('3', dialog)
    expect(game.held[2]).toBe(false)
    dialog.remove()
  })

  it('leaves Space alone when a keyboard-focused button is the target', async () => {
    const game = useGameStore()
    key(' ', wrapper.find('.side-toggle').element)
    expect(game.phase).toBe('idle')
  })
})

describe('game page — focus after a pointer click', () => {
  it('a mouse click on a button gives the focus back, a keyboard click keeps it', () => {
    const button = wrapper.find('.side-toggle').element as HTMLButtonElement
    button.focus()
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }))
    expect(document.activeElement).toBe(button)

    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    expect(document.activeElement).not.toBe(button)
  })
})

describe('game page — variant tabs', () => {
  it('clicking the active variant tab keeps the selected pay table', async () => {
    const game = useGameStore()
    game.setPayTable('job-8-5')
    await wrapper.vm.$nextTick()
    await wrapper.find('.vp-nav__tab--active').trigger('click')
    expect(game.payTableId).toBe('job-8-5')
  })

  it('switches variant directly when there is no session to lose', async () => {
    const game = useGameStore()
    const tab = wrapper.findAll('.vp-nav__tab').find(t => t.text() === 'Deuces Wild')!
    await tab.trigger('click')
    expect(game.payTableId).toBe('deuces-wild-full')
  })

  it('asks before switching variant mid-session, and Cancel keeps the game', async () => {
    const game = useGameStore()
    game.stats.handsPlayed = 3
    const tab = wrapper.findAll('.vp-nav__tab').find(t => t.text() === 'Deuces Wild')!
    await tab.trigger('click')
    expect(game.payTableId).toBe('job-9-6')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)

    const [cancel, confirm] = wrapper.findAll('[role="dialog"] button')
    await cancel!.trigger('click')
    expect(game.payTableId).toBe('job-9-6')

    await tab.trigger('click')
    await wrapper.findAll('[role="dialog"] button')[1]!.trigger('click')
    expect(confirm).toBeDefined()
    expect(game.payTableId).toBe('deuces-wild-full')
    expect(game.stats.handsPlayed).toBe(0)
  })
})

describe('game page — inactivity timeout', () => {
  it('ends the session after five idle minutes once hands have been played', async () => {
    const game = useGameStore()
    const end = vi.spyOn(game, 'endSession').mockImplementation(() => {})
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
    expect(end).not.toHaveBeenCalled()

    game.stats.handsPlayed = 2
    key('x')
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
    expect(end).toHaveBeenCalledTimes(1)
  })
})
