import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createDeck } from '../app/utils/cards'
import { PAY_TABLES } from '../app/utils/payTables'
import { analyzeHand } from '../app/utils/evCalculator'
import { cards } from './helpers/nuxtGlobals'

// Both workers talk to the page through `self`; give them a stand-in and
// drive them exactly as the page does.
interface FakeSelf {
  onmessage: ((e: { data: unknown }) => void) | null
  postMessage: ReturnType<typeof vi.fn>
}

function fakeSelf(): FakeSelf {
  // Each worker module registers its handler on import: start from a clean one
  vi.resetModules()
  const self: FakeSelf = { onmessage: null, postMessage: vi.fn() }
  vi.stubGlobal('self', self)
  return self
}

beforeEach(() => {
  vi.resetModules()
  vi.unstubAllGlobals()
})

describe('EV worker', () => {
  it('answers with the request id and the same analysis the main thread computes', async () => {
    const self = fakeSelf()
    await import('../app/utils/evWorker')
    const dealt = cards('As Ah 7d 7c 4s')
    const remaining = createDeck().filter(c => !dealt.some(d => d.id === c.id))

    self.onmessage!({ data: { id: 7, dealt, payTableId: 'ddb-9-6', remaining, coins: 5 } })

    const { id, options } = self.postMessage.mock.calls[0]![0]
    expect(id).toBe(7)
    expect(options).toHaveLength(32)
    expect(options).toEqual(analyzeHand(dealt, PAY_TABLES['ddb-9-6']!, remaining, 5))
    // Aces up on Double Double Bonus: the aces alone are the best hold
    expect(options[0].heldIndices).toEqual([0, 1])
  }, 60_000)

  it('answers an unknown pay table with no options instead of throwing', async () => {
    const self = fakeSelf()
    await import('../app/utils/evWorker')
    self.onmessage!({ data: { id: 1, dealt: [], payTableId: 'nope', remaining: [], coins: 5 } })
    expect(self.postMessage).toHaveBeenCalledWith({ id: 1, options: [] })
  })
})

describe('simulation worker', () => {
  async function run(seed: number | undefined, numHands = 300, numRuns = 2) {
    const self = fakeSelf()
    await import('../app/utils/simulationWorker')
    const targets = [{ payTable: PAY_TABLES['job-9-6'] }, { payTable: PAY_TABLES['deuces-wild-full'] }]
    self.onmessage!({ data: { type: 'runAll', targets, numHands, numRuns, coins: 5, seed } })
    return self.postMessage.mock.calls.map(c => c[0])
  }

  it('reports progress, one result per variant and run, then allDone', async () => {
    const messages = await run(1234)
    const results = messages.filter(m => m.type === 'result')
    expect(results.map(m => [m.variantIndex, m.runIndex])).toEqual([[0, 0], [0, 1], [1, 0], [1, 1]])
    expect(messages.filter(m => m.type === 'progress')).toHaveLength(4 * 3)
    expect(messages.at(-1)).toEqual({ type: 'allDone' })
  })

  it('accounts for every hand and every coin', async () => {
    const results = (await run(99)).filter(m => m.type === 'result').map(m => m.result)
    for (const r of results) {
      const table = PAY_TABLES[r.payTableId]!
      expect(r.handsPlayed).toBe(300)
      expect(r.totalWagered).toBe(1500)
      expect(r.theoreticalReturn).toBe(table.returnPct)
      const counted = Object.values(r.handFrequencies as Record<string, number>).reduce((a, b) => a + b, 0)
      expect(counted).toBe(300)
      // Returned coins are exactly the pay table applied to the frequencies
      let paid = 0
      for (const [name, n] of Object.entries(r.handFrequencies as Record<string, number>)) {
        paid += (table.hands.find(h => h.name === name)?.pays[4] ?? 0) * n
      }
      expect(r.totalReturned).toBe(paid)
      expect(r.actualReturn).toBeCloseTo(paid / 1500 * 100, 10)
    }
  })

  it('is reproducible for a pinned seed, and each run gets its own stream', async () => {
    const pick = (ms: { type: string, result?: { totalReturned: number, handFrequencies: unknown } }[]) =>
      ms.filter(m => m.type === 'result').map(m => [m.result!.totalReturned, m.result!.handFrequencies])
    const a = pick(await run(42))
    const b = pick(await run(42))
    expect(a).toEqual(b)
    // Two runs of one variant must not replay the same shuffles
    expect(a[0]).not.toEqual(a[1])
  })

  it('draws a fresh seed when none is pinned and ignores other messages', async () => {
    const getRandomValues = vi.spyOn(crypto, 'getRandomValues')
    const messages = await run(undefined, 50, 1)
    expect(getRandomValues).toHaveBeenCalled()
    expect(messages.at(-1)).toEqual({ type: 'allDone' })
    getRandomValues.mockRestore()

    const self = fakeSelf()
    await import('../app/utils/simulationWorker')
    self.onmessage!({ data: { type: 'something-else' } })
    expect(self.postMessage).not.toHaveBeenCalled()
  })
})
