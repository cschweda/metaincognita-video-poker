// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import GameMachine from '../app/components/GameMachine.vue'
import SkinPicker from '../app/components/SkinPicker.vue'
import SkinScene from '../app/components/SkinScene.vue'
import { DEFAULT_SKIN, useSkin } from '../app/composables/useSkin'
import { useGameStore } from '../app/stores/game'
import { play, playNotes } from '../app/utils/casinoAudio'
import { SKINS } from '../app/utils/skins'
import { phrase, winMusic } from '../app/utils/skins/music'
import { MAX_PARTICLES, Particles } from '../app/utils/skins/particles'
import { cards, installNuxtGlobals } from './helpers/nuxtGlobals'

vi.mock('~/utils/evAnalysisClient', () => ({
  analyzeHandAsync: vi.fn(() => new Promise(() => {}))
}))
const { stopNotes } = vi.hoisted(() => ({ stopNotes: vi.fn() }))
vi.mock('../app/utils/casinoAudio', () => ({ play: vi.fn(), playNotes: vi.fn(() => stopNotes) }))

const stubs = { PayTableDisplay: true, CardHand: true, ResultDisplay: true, ControlBar: true }

beforeEach(() => {
  installNuxtGlobals()
  localStorage.clear()
  useSkin().setSkin('classic')
  vi.useFakeTimers()
  vi.clearAllMocks()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Deals, swaps in a known hand, holds it all and draws. */
async function playPat(hand: string) {
  const game = useGameStore()
  game.deal()
  await vi.advanceTimersByTimeAsync(700)
  game.hand = cards(hand)
  game.held = [true, true, true, true, true]
  game.draw()
  await vi.advanceTimersByTimeAsync(1000)
  expect(game.phase).toBe('result')
  await nextTick()
}

describe('choosing a look', () => {
  it('remembers a choice, and ignores a look it does not know', () => {
    const { skinId, skin, setSkin } = useSkin()
    expect(skin.value, 'Classic is no skin at all').toBeNull()
    setSkin('garden')
    expect(localStorage.getItem('vp-skin')).toBe('garden')
    setSkin('volcano')
    expect(skinId.value).toBe(DEFAULT_SKIN)
  })

  it.each([['garden', 'garden'], ['classic', 'classic'], ['gone', 'strip'], [null, 'strip']])('a saved %s loads as %s', async (saved, id) => {
    if (saved === null) localStorage.removeItem('vp-skin')
    else localStorage.setItem('vp-skin', saved)
    vi.resetModules()
    const fresh = await import('../app/composables/useSkin')
    expect(fresh.useSkin().skinId.value).toBe(id)
  })

  it('works when storage is blocked', async () => {
    const no = () => {
      throw new Error('blocked')
    }
    vi.stubGlobal('localStorage', { getItem: no, setItem: no })
    vi.resetModules()
    const { useSkin: fresh } = await import('../app/composables/useSkin')
    fresh().setSkin('canal')
    expect(fresh().skinId.value).toBe('canal')
  })

  it('Classic always shows the side panels; a skin can hide them', async () => {
    const { showPanels, setSkin } = useSkin()
    const wrapper = mount(SkinPicker)
    expect(wrapper.find('[data-test="panels-toggle"]').exists()).toBe(false)
    await wrapper.get('select').setValue('canal')
    await wrapper.get('[data-test="panels-toggle"]').trigger('click')
    expect(showPanels.value).toBe(false)
    setSkin('classic')
    expect(showPanels.value).toBe(true)
    useSkin().togglePanels()
  })

  it('gives the focus back after a mouse choice, so Space deals; keeps it for the keyboard', async () => {
    const wrapper = mount(SkinPicker, { attachTo: document.body })
    const select = wrapper.get('select')
    select.element.focus()
    await select.trigger('pointerdown')
    await select.setValue('strip')
    expect(document.activeElement).not.toBe(select.element)
    select.element.focus()
    await select.trigger('keydown')
    await select.setValue('canal')
    expect(document.activeElement).toBe(select.element)
    wrapper.unmount()
  })
})

describe('skin music', () => {
  it('Classic keeps its own chimes', async () => {
    const wrapper = mount(GameMachine, { global: { stubs } })
    await playPat('Js Jh 7d 7c 2s')
    expect(playNotes).not.toHaveBeenCalled()
    expect(play).toHaveBeenCalledWith('win')
    wrapper.unmount()
  })

  it.each(SKINS.map(s => [s.id, s] as const))('%s plays its deal, its draw and its win, and a new deal cuts the win off', async (id, skin) => {
    useSkin().setSkin(id)
    const wrapper = mount(GameMachine, { global: { stubs } })
    await playPat('Ts Js Qs Ks As')
    expect(vi.mocked(playNotes).mock.calls.map(c => c[0])).toEqual([
      phrase(skin.tune, 'deal'), phrase(skin.tune, 'draw'), winMusic(skin.tune, 'royal')
    ])
    expect(play).not.toHaveBeenCalledWith('bigWin')
    stopNotes.mockClear()
    useGameStore().deal()
    await nextTick()
    expect(stopNotes).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('a bigger win plays longer; a loss or an even hand plays none', () => {
    const { tune } = SKINS[0]!
    const lengths = (['loss', 'push', 'small', 'medium', 'big', 'royal'] as const).map(t => winMusic(tune, t).length)
    expect(lengths.slice(0, 2)).toEqual([0, 0])
    expect(lengths.slice(1)).toEqual([...lengths.slice(1)].sort((a, b) => a - b))
    expect(new Set(lengths.slice(1)).size).toBe(5)
  })
})

describe('the scene', () => {
  const scene = () => mount(SkinScene, { props: { skin: SKINS[0]! } })
  const look = (w: ReturnType<typeof scene>) => w.get('[data-test="skin-scene"]').classes().filter(c => c.startsWith('is-'))

  it('moves with the deal and the draw, lights up for a win and dims for a loss', async () => {
    const wrapper = scene()
    const game = useGameStore()
    expect(look(wrapper)).toEqual([])
    game.deal()
    await nextTick()
    expect(look(wrapper)).toEqual(['is-moving'])
    await vi.advanceTimersByTimeAsync(700)
    expect(look(wrapper)).toEqual([])
    game.draw()
    await nextTick()
    expect(look(wrapper)).toEqual(['is-moving'])
    await vi.advanceTimersByTimeAsync(2000)
    await playPat('Js Jh 7d 7c 2s')
    expect(look(wrapper)).toEqual(['is-up'])
    await playPat('2s 5h 7d 9c Js')
    expect(look(wrapper)).toEqual(['is-down'])
    wrapper.unmount()
  })

  it('gives nothing away before the draw: a dealt royal looks like a dealt nothing', async () => {
    const shots: string[] = []
    for (const hand of ['Ts Js Qs Ks As', '2s 5h 7d 9c Js']) {
      installNuxtGlobals()
      const wrapper = scene()
      const game = useGameStore()
      game.deal()
      game.hand = cards(hand)
      await vi.advanceTimersByTimeAsync(700)
      expect(game.phase).toBe('dealt')
      shots.push(wrapper.html())
      wrapper.unmount()
    }
    expect(shots[0]).toBe(shots[1])
  })

  it('a royal gets the banner, and the next deal ends it at once', async () => {
    const wrapper = scene()
    await playPat('Ts Js Qs Ks As')
    expect(wrapper.get('[data-test="win-banner"]').text()).toContain('Royal Flush')
    useGameStore().deal()
    await nextTick()
    expect(wrapper.find('[data-test="win-banner"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('reduced motion: no animation loop, and the banner shows the full amount', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
    const loop = vi.spyOn(window, 'requestAnimationFrame')
    const wrapper = scene()
    await playPat('Ts Js Qs Ks As')
    expect(loop).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="win-banner"]').text()).toContain('$1000.00')
    wrapper.unmount()
  })

  it.each(SKINS.map(s => [s.id, s] as const))('%s paints and draws, calm and wild', (_id, skin) => {
    const gradient = { addColorStop: vi.fn() }
    const c = new Proxy({} as Record<string, unknown>, {
      get: (o, k: string) => o[k] ??= vi.fn(() => gradient),
      set: (o, k: string, v) => {
        o[k] = v
        return true
      }
    }) as unknown as CanvasRenderingContext2D
    skin.paint(c)
    for (const fury of [0, 1, 2]) skin.draw(c, 12.3, fury)
    expect(c.fill).toHaveBeenCalled()
    for (const [, color] of gradient.addColorStop.mock.calls) expect(color).toMatch(/^#([0-9a-f]{6}|[0-9a-f]{8})$/i)
  })

  it('particles are capped, fall and go away', () => {
    const p = new Particles()
    p.coins(0, 0, 10, 200)
    p.confetti(0, 0, 10, 200, ['#fff'])
    p.burst(0, 0, '#fff', 20, 4)
    expect(p.count).toBe(MAX_PARTICLES)
    for (let i = 0; i < 300; i++) p.step(1, 400)
    expect(p.count).toBe(0)
  })
})
