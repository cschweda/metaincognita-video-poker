import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAnalysisStore } from '../app/stores/analysis'
import type { SimulationResult } from '../app/utils/simulationWorker'

// A stand-in Worker the test drives by hand, as the real simulation worker
// would: progress, result, allDone — or an error.
class FakeWorker {
  static instances: FakeWorker[] = []
  static failConstruction = false
  onmessage: ((e: { data: unknown }) => void) | null = null
  onerror: ((e: unknown) => void) | null = null
  posted: unknown[] = []
  terminated = false
  constructor() {
    if (FakeWorker.failConstruction) throw new Error('blocked by policy')
    FakeWorker.instances.push(this)
  }

  postMessage(msg: unknown) {
    this.posted.push(msg)
  }

  terminate() {
    this.terminated = true
  }

  emit(data: unknown) {
    this.onmessage?.({ data })
  }
}

function result(variantIndex: number, actualReturn: number): SimulationResult {
  return {
    payTableId: 'x', variant: `V${variantIndex}`, shortName: 's', theoreticalReturn: 99.54,
    handsPlayed: 1000, totalWagered: 5000, totalReturned: 5000, actualReturn, handFrequencies: {}, durationMs: 10
  }
}

describe('analysis store — a simulation run', () => {
  beforeEach(() => {
    FakeWorker.instances = []
    FakeWorker.failConstruction = false
    vi.stubGlobal('Worker', FakeWorker)
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends one runAll job covering every variant with the chosen settings', () => {
    const store = useAnalysisStore()
    expect(store.unavailableReason).toBeNull()
    store.handsPerRun = 500
    store.numRuns = 1
    expect(store.totalHands).toBe(500 * 6)

    store.startAnalysis()

    expect(store.status).toBe('running')
    const job = FakeWorker.instances[0]!.posted[0] as { type: string, targets: { payTable: { id: string } }[], numHands: number, numRuns: number, coins: number }
    expect(job.type).toBe('runAll')
    expect(job.targets.map(t => t.payTable.id)).toEqual(store.simTargets.map(t => t.payTable.id))
    expect(job).toMatchObject({ numHands: 500, numRuns: 1, coins: 5 })
    expect(store.lastRun).toEqual({ handsPerRun: 500, numRuns: 1, totalHands: 3000 })
  })

  it('tracks progress, publishes results as they land and finishes on allDone', () => {
    const store = useAnalysisStore()
    store.numRuns = 1
    store.startAnalysis()
    const worker = FakeWorker.instances[0]!

    worker.emit({ type: 'progress', variantIndex: 0, runIndex: 0, completed: 500, total: 1000 })
    expect(store.runPhase).toBe('Jacks or Better — Run 1/1')
    // Half of the first of six jobs
    expect(store.runProgress).toBe(8)

    worker.emit({ type: 'result', variantIndex: 0, runIndex: 0, result: result(0, 101) })
    expect(store.results[0]).toHaveLength(1)
    expect(store.runProgress).toBe(17)

    // The selects stay editable: the frozen run settings must not follow them
    store.numRuns = 5
    worker.emit({ type: 'progress', variantIndex: 1, runIndex: 0, completed: 0, total: 1000 })
    expect(store.runPhase).toMatch(/Run 1\/1$/)
    expect(store.lastRun!.numRuns).toBe(1)

    worker.emit({ type: 'allDone' })
    expect(store.status).toBe('done')
    expect(store.runProgress).toBe(100)
    expect(store.runTimestamp).not.toBeNull()
    expect(store.runPhase).toBe('')
    expect(worker.terminated).toBe(true)
  })

  it('does not start a second run while one is running', () => {
    const store = useAnalysisStore()
    store.startAnalysis()
    store.startAnalysis()
    expect(FakeWorker.instances).toHaveLength(1)
  })

  it('cancel stops the worker, keeps partial results and says so', () => {
    const store = useAnalysisStore()
    store.cancelAnalysis() // nothing running: a no-op
    expect(store.runCancelled).toBe(false)

    store.startAnalysis()
    const worker = FakeWorker.instances[0]!
    worker.emit({ type: 'result', variantIndex: 2, runIndex: 0, result: result(2, 97) })

    store.cancelAnalysis()

    expect(worker.terminated).toBe(true)
    expect(store.status).toBe('idle')
    expect(store.runCancelled).toBe(true)
    expect(store.runTimestamp).toBeNull()
    expect(store.results[2]).toHaveLength(1)

    // A new run clears the cancelled state and the old results
    store.startAnalysis()
    expect(store.runCancelled).toBe(false)
    expect(store.results).toEqual([])
  })

  it('a worker crash ends the run with an explanation', () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {})
    const store = useAnalysisStore()
    store.startAnalysis()
    const worker = FakeWorker.instances[0]!

    worker.onerror!(new Error('boom'))

    expect(store.status).toBe('idle')
    expect(store.runError).toMatch(/stopped unexpectedly/)
    expect(worker.terminated).toBe(true)
    errorLog.mockRestore()
  })

  it('a worker that cannot be constructed leaves the page idle with a reason', () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {})
    FakeWorker.failConstruction = true
    const store = useAnalysisStore()

    store.startAnalysis()

    expect(store.status).toBe('idle')
    expect(store.unavailableReason).toMatch(/could not be started/)
    errorLog.mockRestore()
  })
})
