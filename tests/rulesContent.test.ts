// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import App from '../app/app.vue'
import { VARIANT_RULES } from '../app/utils/variantRules'
import { PAY_TABLES, PAY_TABLE_GROUPS } from '../app/utils/payTables'
import { PERSONAS, gutFeelGaryHold } from '../app/utils/botPersonas'
import { analyzeHand } from '../app/utils/evCalculator'
import { createDeck } from '../app/utils/cards'
import { useGameStore } from '../app/stores/game'
import { installNuxtGlobals, cards } from './helpers/nuxtGlobals'

function ev(table: string, hand: string) {
  const dealt = cards(hand)
  const rest = createDeck().filter(c => !dealt.some(d => d.id === c.id))
  const options = analyzeHand(dealt, PAY_TABLES[table]!, rest, 5)
  return (held: string) => {
    const ids = held ? cards(held).map(c => c.id).sort().join() : ''
    return options.find(o => o.heldCards.map(c => c.id).sort().join() === ids)!.expectedValue
  }
}

describe('rules text stays in step with the pay tables', () => {
  it('every variant on offer has rules, and one ranking line per paying hand', () => {
    for (const group of PAY_TABLE_GROUPS) {
      const rules = VARIANT_RULES[group.variant]
      expect(rules, group.variant).toBeDefined()
      const table = PAY_TABLES[group.tables[0]!]!
      expect(rules!.handRankings, group.variant).toHaveLength(table.hands.length)
      expect(rules!.variant).toBe(group.variant)
    }
  })

  it('the Jacks or Better pay-table notes quote each table\'s real return', () => {
    const notes = VARIANT_RULES['Jacks or Better']!.payTableVariants!
    const tables = PAY_TABLE_GROUPS.find(g => g.variant === 'Jacks or Better')!.tables
    expect(notes.map(n => n.returnPct)).toEqual(tables.map(id => PAY_TABLES[id]!.returnPct))
  })
})

describe('numbers quoted in the rules text are the calculator\'s', () => {
  it('Deuces Wild, two deuces: four to a wild royal and suited 6-7 beat the bare deuces', () => {
    const text = VARIANT_RULES['Deuces Wild']!.strategyNotes.join(' ')
    expect(text).toContain('4.62 vs 3.25')
    expect(text).toContain('3.34 vs 3.25')

    const royal = ev('deuces-wild-full', '2s 2h Kd Qd 7c')
    expect(royal('2s 2h Kd Qd')).toBeCloseTo(4.62, 2)
    expect(royal('2s 2h')).toBeCloseTo(3.25, 2)

    const connectors = ev('deuces-wild-full', '2s 2h 6d 7d Jc')
    expect(connectors('2s 2h 6d 7d')).toBeCloseTo(3.34, 2)
    expect(connectors('2s 2h')).toBeCloseTo(3.25, 2)
  }, 60_000)

  it('Double Bonus: four to a royal breaks a made flush, 18.64 vs 7', () => {
    expect(VARIANT_RULES['Double Bonus']!.strategyDifferences.join(' ')).toContain('18.64 vs 7')
    const hand = ev('double-bonus-10-7', 'Ah Kh Qh Jh 5h')
    expect(hand('Ah Kh Qh Jh')).toBeCloseTo(18.64, 2)
    expect(hand('Ah Kh Qh Jh 5h')).toBe(7)
  }, 60_000)

  it('Jacks or Better: four to a straight flush beats a high pair but never a pat flush or straight', () => {
    const pair = ev('job-9-6', 'Jh Jd Th 9h 8h')
    expect(pair('Jh Th 9h 8h')).toBeGreaterThan(pair('Jh Jd'))
    const flush = ev('job-9-6', 'Jh Th 9h 8h 2h')
    expect(flush('Jh Th 9h 8h 2h')).toBeGreaterThan(flush('Jh Th 9h 8h'))
    const straight = ev('job-9-6', 'Jh Th 9h 8h 7d')
    expect(straight('Jh Th 9h 8h 7d')).toBeGreaterThan(straight('Jh Th 9h 8h'))
  }, 60_000)

  it('Bonus Poker Deluxe: a high pair is worth far more than a low one', () => {
    expect(VARIANT_RULES['Bonus Poker Deluxe']!.strategyNotes.join(' ')).toContain('1.52 vs 0.81')
    expect(ev('bonus-deluxe-8-6', 'Ks Kh 7d 5c 3s')('Ks Kh')).toBeCloseTo(1.52, 2)
    expect(ev('bonus-deluxe-8-6', '9s 9h 7d 5c 3s')('9s 9h')).toBeCloseTo(0.81, 2)
  }, 60_000)

  it('Deuces Wild, no deuce: hold one bare pair, and only one of two pair', () => {
    const text = VARIANT_RULES['Deuces Wild']!.strategyNotes.join(' ')
    expect(text).toContain('0.56 vs 0.51')
    const pair = ev('deuces-wild-full', '9s 9h Kd 5c 3s')
    expect(pair('9s 9h')).toBeGreaterThan(pair(''))
    const twoPair = ev('deuces-wild-full', '9s 9h 5d 5c Ks')
    expect(twoPair('9s 9h')).toBeCloseTo(0.56, 2)
    expect(twoPair('9s 9h 5d 5c')).toBeCloseTo(0.51, 2)
  }, 60_000)

  it('Deuces Wild, one deuce: the bare deuce beats a plain flush or straight draw', () => {
    const flush = ev('deuces-wild-full', '2s Kh 9h 5h 7c')
    expect(flush('2s')).toBeGreaterThan(flush('2s Kh 9h 5h'))
    const straight = ev('deuces-wild-full', '2s 6h 7d 8c Ks')
    expect(straight('2s')).toBeGreaterThan(straight('2s 6h 7d 8c'))
  }, 60_000)

  it('6/5 Jacks or Better is not called worse than American roulette', () => {
    const note = VARIANT_RULES['Jacks or Better']!.payTableVariants!.find(v => v.returnPct === 95)!
    expect(note.description).not.toMatch(/worse than roulette/)
    expect(100 - 95).toBeLessThan(5.26)
  })
})

describe('Gut-Feel Gary plays what his description says', () => {
  const description = PERSONAS.find(p => p.id === 'gut-feel-gary')!.description
  const held = (hand: string) => gutFeelGaryHold(cards(hand)).sort()

  it('keeps a kicker with trips and an Ace with a low pair', () => {
    expect(description).toContain('kicker with three of a kind')
    expect(held('7s 7h 7d Kc 4s')).toEqual([0, 1, 2, 3])
    expect(held('7s 7h Ad Kc 4s')).toEqual([0, 1, 2])
    // No Ace: just the pair — he does not prefer high cards to a low pair
    expect(held('7s 7h Qd Kc 4s')).toEqual([0, 1])
  })

  it('holds every high card, ignores draws, and discards a hand with nothing', () => {
    expect(held('As Kh Qd 4c 9s')).toEqual([0, 1, 2])
    expect(held('3h 5h 8h 9h Kc')).toEqual([4])
    expect(held('3h 5d 8c 9h Ts')).toEqual([])
  })
})

describe('app shell — leaving with a session in progress', () => {
  beforeEach(() => installNuxtGlobals())
  afterEach(() => document.body.replaceChildren())

  const stubs = { UApp: { template: '<div><slot /></div>' }, NuxtLayout: { template: '<div><slot /></div>' }, NuxtPage: true }

  function unload() {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }

  it('lets the page go when there is nothing to lose, and asks once a hand is live or played', () => {
    const wrapper = mount(App, { global: { stubs } })
    const game = useGameStore()
    expect(unload()).toBe(false)

    game.phase = 'dealt'
    expect(unload()).toBe(true)

    game.phase = 'idle'
    game.stats.handsPlayed = 1
    expect(unload()).toBe(true)

    // The listener goes away with the app
    wrapper.unmount()
    expect(unload()).toBe(false)
  })
})
