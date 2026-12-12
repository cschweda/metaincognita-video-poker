// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed } from 'vue'
import SingleCard from '../app/components/SingleCard.vue'

beforeEach(() => {
  (globalThis as Record<string, unknown>).computed = computed
})

function mountCard() {
  return mount(SingleCard, {
    attachTo: document.body,
    props: {
      card: { rank: 12, suit: 'hearts', id: '12h' },
      isHeld: false,
      isDimmed: false,
      isFaceDown: false,
      canHold: true
    }
  })
}

describe('SingleCard — focus after a hold toggle', () => {
  it('a pointer click toggles the hold and gives the focus back', async () => {
    // A focused button takes the next Space/Enter as its own click, so a
    // card left focused by the mouse turned "Space to draw" into a second
    // toggle of that card.
    const wrapper = mountCard()
    const card = wrapper.find('button.card')
    ;(card.element as HTMLElement).focus()
    expect(document.activeElement).toBe(card.element)

    await card.trigger('click', { detail: 1 })

    expect(wrapper.emitted('toggleHold')).toHaveLength(1)
    expect(document.activeElement).not.toBe(card.element)
    wrapper.unmount()
  })

  it('a keyboard activation toggles the hold and keeps the focus on the card', async () => {
    const wrapper = mountCard()
    const card = wrapper.find('button.card')
    ;(card.element as HTMLElement).focus()

    // Space/Enter on a focused button dispatches a click with detail 0
    await card.trigger('click', { detail: 0 })

    expect(wrapper.emitted('toggleHold')).toHaveLength(1)
    expect(document.activeElement).toBe(card.element)
    wrapper.unmount()
  })
})
