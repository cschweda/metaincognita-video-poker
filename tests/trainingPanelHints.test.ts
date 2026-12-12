// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import TrainingPanel from '../app/components/TrainingPanel.vue'
import { useGameStore } from '../app/stores/game'

beforeEach(() => {
  const g = globalThis as Record<string, unknown>
  g.computed = computed
  g.ref = ref
  g.useGameStore = useGameStore
  setActivePinia(createPinia())
})

const stubs = {
  TrainingOptimalPlay: { template: '<div data-test="optimal-play" />' },
  TrainingCurrentSelection: { template: '<div data-test="current-selection" />' },
  HoldOptionsTable: { template: '<div data-test="hold-options" />' },
  TrainingResultBanner: true,
  TrainingHandRecap: true,
  TrainingSessionStats: true,
  TrainingHandHistoryList: true,
  PersonaComparison: true
}

function dealtPanel(showHints: boolean) {
  const game = useGameStore()
  game.showHints = showHints
  game.phase = 'dealt'
  game.optimalPlay = { heldIndices: [0, 1], heldCards: [], expectedValue: 1.5, handDistribution: {} }
  return mount(TrainingPanel, { global: { stubs } })
}

describe('TrainingPanel — hints before the draw', () => {
  it('shows the optimal play while deciding when hints are on', () => {
    const wrapper = dealtPanel(true)
    expect(wrapper.find('[data-test="optimal-play"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="hold-options"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="hints-hidden"]').exists()).toBe(false)
  })

  it('reveals nothing about the answer while deciding when hints are off', () => {
    const wrapper = dealtPanel(false)
    expect(wrapper.find('[data-test="hints-hidden"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="optimal-play"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="current-selection"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="hold-options"]').exists()).toBe(false)
  })

  it('the toggle flips the preference and reports its state', async () => {
    const wrapper = dealtPanel(true)
    const toggle = wrapper.find('[data-test="hints-toggle"]')
    expect(toggle.attributes('aria-pressed')).toBe('true')
    await toggle.trigger('click')
    expect(useGameStore().showHints).toBe(false)
    expect(wrapper.find('[data-test="hints-hidden"]').exists()).toBe(true)
  })
})
