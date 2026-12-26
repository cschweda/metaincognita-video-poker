// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import DefaultLayout from '../app/layouts/default.vue'
import AppHubLink from '../app/components/AppHubLink.vue'
import SoundSwitches from '../app/components/SoundSwitches.vue'
import { isSoundOn, setOnFloor, setSoundOn } from '../app/utils/casinoAudio'
import { installNuxtGlobals } from './helpers/nuxtGlobals'

vi.mock('../app/utils/casinoAudio', async (original) => {
  const kit = await original<typeof import('../app/utils/casinoAudio')>()
  return { ...kit, setOnFloor: vi.fn(kit.setOnFloor) }
})

// Not `import.meta.url` — under the happy-dom environment that is an http URL,
// not a file one. Vitest runs from the project root.
const appDir = resolve(process.cwd(), 'app')

// The real AppHubLink is mounted, not a stub — this asserts the actual control
// a player gets. Nuxt auto-imports it in the app; plain Vitest needs it named.
const mountOptions = {
  global: {
    components: { AppHubLink, SoundSwitches },
    stubs: { UIcon: true, AppFooter: true, NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } }
  }
}

// `useRoute` is a Nuxt auto-import, so it is a free identifier in the SFC; a
// global read resolves it. The layout asks the route only where the crowd is
// heard; if someone ever gates the hub exit behind
// `v-if="useRoute().path !== '/'"`, these cases go red.
function mountAt(path: string) {
  installNuxtGlobals()
  vi.stubGlobal('useRoute', () => ({ path }))
  return mount(DefaultLayout, mountOptions)
}

describe('default layout', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  // The whole point of the feature: there is no route you can get stranded on.
  it.each([
    ['the index', '/'],
    ['the game', '/game'],
    ['the analysis page', '/analysis'],
    ['the history page', '/history']
  ])('shows the hub exit on %s', (_where, path) => {
    const a = mountAt(path).get('[data-test="hub-link"]')
    expect(a.element.tagName).toBe('A')
    expect(a.attributes('href')).toBe('https://metaincognita.com/#casino-table-games')
    expect(a.attributes('target')).toBeUndefined()
  })

  it('goes back to the machine selection from every page but that one', () => {
    for (const path of ['/game', '/analysis', '/history']) {
      expect(mountAt(path).get('[data-test="machines-link"]').attributes('href')).toBe('/')
    }
    expect(mountAt('/').find('[data-test="machines-link"]').exists()).toBe(false)
  })

  it('puts the bottom bar under every page', () => {
    for (const path of ['/', '/game', '/analysis', '/history']) {
      expect(mountAt(path).find('main + app-footer-stub').exists()).toBe(true)
    }
  })

  it('pins the hub exit to the far left of the status bar', () => {
    // Prominence is the point — it is the first thing in the bar, ahead of the
    // app's own wordmark.
    const bar = mountAt('/').get('nav')
    expect(bar.element.querySelector('[data-test="hub-link"]')).toBe(bar.element.firstElementChild)
  })

  // Guards the two ways a route could still lose the exit: the page could opt
  // out of the layout, or app.vue could stop applying layouts at all.
  it('applies the layout to every route — app.vue wraps the page in NuxtLayout', () => {
    expect(readFileSync(`${appDir}/app.vue`, 'utf8')).toContain('<NuxtLayout>')
  })

  it('has no page opting out of the default layout', () => {
    const pages = readdirSync(`${appDir}/pages`).filter(f => f.endsWith('.vue'))
    expect(pages.length).toBeGreaterThan(0)

    for (const page of pages) {
      const meta = readFileSync(`${appDir}/pages/${page}`, 'utf8').match(/definePageMeta\(([\s\S]*?)\)/)
      expect(meta?.[1] ?? '', `${page} must not override the default layout`).not.toMatch(/\blayout\b/)
    }
  })
})

describe('sound switches in the status bar', () => {
  beforeEach(() => {
    setSoundOn('game', true)
    setSoundOn('floor', true)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('start on, and each turns off alone', async () => {
    const wrapper = mountAt('/')
    const game = wrapper.get('nav [data-test="sound-game"]')
    const crowd = wrapper.get('nav [data-test="sound-floor"]')
    const states = () => [game, crowd].map(b => b.attributes('aria-checked'))
    expect([game, crowd].map(b => b.attributes('role'))).toEqual(['switch', 'switch'])
    expect(states()).toEqual(['true', 'true'])
    await crowd.trigger('click')
    expect(states()).toEqual(['true', 'false'])
    expect([isSoundOn('game'), isSoundOn('floor')]).toEqual([true, false])
    await game.trigger('click')
    expect(states()).toEqual(['false', 'false'])
    wrapper.unmount()
  })

  it.each([['/', true], ['/game', true], ['/analysis', false], ['/history', false]])('the crowd around you on %s: %s', (path, here) => {
    const wrapper = mountAt(path)
    expect(vi.mocked(setOnFloor).mock.lastCall).toEqual([here])
    wrapper.unmount()
  })
})
