// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import AnalysisPage from '../app/pages/analysis.vue'
import { useAnalysisStore } from '../app/stores/analysis'
import type { SimulationResult } from '../app/utils/simulationWorker'
import { installNuxtGlobals, uiStubs } from './helpers/nuxtGlobals'

const stubs = { ...uiStubs, AppFooter: true }

beforeEach(() => installNuxtGlobals())

/** The run/cancel control: the first button after the header's Home link */
const runButton = (wrapper: ReturnType<typeof mount>) => wrapper.findAll('button')[1]!

function run(actualReturn: number, totalReturned: number): SimulationResult {
  return {
    payTableId: 'job-9-6', variant: 'Jacks or Better', shortName: '9/6', theoreticalReturn: 99.54,
    handsPlayed: 1000, totalWagered: 5000, totalReturned, actualReturn,
    handFrequencies: { 'Nothing': 550, 'Jacks or Better': 210, 'Two Pair': 240 }, durationMs: 1500
  }
}

describe('analysis page', () => {
  it('explains itself before a run, and why it cannot run without Web Workers', () => {
    const wrapper = mount(AnalysisPage, { global: { stubs } })
    // The node/happy-dom test environment has no Worker
    expect(wrapper.text()).toContain('The analysis cannot run in this browser')
    expect(wrapper.find('[role="alert"]').text()).toMatch(/Web Worker/)
    expect(wrapper.text()).toContain('18,000 total hands across 6 variants')
  })

  it('offers the run sized by the selects, and Cancel while running', async () => {
    const store = useAnalysisStore()
    store.unavailableReason = null
    const wrapper = mount(AnalysisPage, { global: { stubs } })
    expect(runButton(wrapper).text()).toBe('Run 18,000-Hand Analysis')

    await wrapper.find('#analysis-hands-per-run').setValue('5000')
    expect(store.handsPerRun).toBe(5000)
    expect(runButton(wrapper).text()).toBe('Run 90,000-Hand Analysis')

    store.status = 'running'
    store.runPhase = 'Deuces Wild — Run 2/3'
    store.runProgress = 61
    await wrapper.vm.$nextTick()
    expect(runButton(wrapper).text()).toBe('Cancel')
    expect(wrapper.text()).toContain('Deuces Wild — Run 2/3')
    expect(wrapper.text()).toContain('61%')
    expect(wrapper.find('#analysis-num-runs').attributes('disabled')).toBeDefined()
  })

  it('reports each variant: average, signed deviation, range, per-run rows and frequencies', () => {
    const store = useAnalysisStore()
    store.unavailableReason = null
    store.status = 'done'
    store.runTimestamp = 'December 12, 2026'
    store.runDuration = 4
    store.lastRun = { handsPerRun: 1000, numRuns: 2, totalHands: 12000 }
    store.results = [[run(97.54, 4877), run(103.54, 5177)], []]
    const wrapper = mount(AnalysisPage, { global: { stubs } })
    const text = wrapper.text()

    expect(wrapper.findAll('section h2')).toHaveLength(1)
    expect(text).toContain('100.54%') // average of the two runs
    expect(text).toContain('+1.00%') // deviation from 99.54
    expect(text).toContain('97.5% – 103.5%')
    // 4.42 bets per hand over 2,000 hands: 100 × 4.42 / √2000
    expect(text).toContain('typical swing ±9.9')
    expect(text).toContain('12,000 hands')
    const rows = wrapper.findAll('tbody')[0]!.findAll('tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('-2.00%')
    expect(rows[0]!.text()).toContain('-123')
    expect(rows[1]!.text()).toContain('+177')
    // Frequencies come from the last run, most common first
    const freq = wrapper.findAll('tbody')[1]!.findAll('tr')
    expect(freq.map(r => r.find('td').text())).toEqual(['Nothing', 'Two Pair', 'Jacks or Better'])
    expect(freq[0]!.text()).toContain('55.00%')
    expect(text).toContain('About Convergence')
  })

  it('colors a result by the swing expected for its sample size', () => {
    const store = useAnalysisStore()
    store.unavailableReason = null
    store.status = 'done'
    // One run of 1,000 hands: ±14 points is one standard deviation
    store.results = [[run(80, 4000)], [run(180, 9000)]]
    const wrapper = mount(AnalysisPage, { global: { stubs } })
    const average = (i: number) => wrapper.findAll('section')[i]!.findAll('.text-lg.font-mono')[1]!.classes()
    expect(average(0)).toContain('text-green-400')
    expect(average(1)).toContain('text-amber-400')
  })

  it('says when results are partial after a cancel or a crash', async () => {
    const store = useAnalysisStore()
    store.unavailableReason = null
    store.runCancelled = true
    store.results = [[run(99, 4950)]]
    const wrapper = mount(AnalysisPage, { global: { stubs } })
    expect(wrapper.find('[role="status"]').text()).toContain('the results below are partial')
    expect(runButton(wrapper).text()).toBe('Run New Analysis')

    store.runError = 'The simulation stopped unexpectedly.'
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[role="alert"]').text()).toContain('stopped unexpectedly')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })

  it('downloads a report built from the frozen run settings', async () => {
    const store = useAnalysisStore()
    store.unavailableReason = null
    store.status = 'done'
    store.runTimestamp = 'December 12, 2026'
    store.runDuration = 4
    store.lastRun = { handsPerRun: 1000, numRuns: 2, totalHands: 12000 }
    store.handsPerRun = 10000 // changed after the run: must not leak into the report
    store.results = [[run(97.54, 4877), run(103.54, 5177)], []]

    let report = ''
    const OriginalBlob = globalThis.Blob
    vi.stubGlobal('Blob', class extends OriginalBlob {
      constructor(parts: BlobPart[], options?: BlobPropertyBag) {
        super(parts, options)
        report = parts.join('')
      }
    })
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:r'), revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    const wrapper = mount(AnalysisPage, { global: { stubs } })
    await wrapper.findAll('button').find(b => b.text().includes('Download Full Report'))!.trigger('click')

    expect(click).toHaveBeenCalledTimes(1)
    expect(report).toContain('Hands per run: 1,000 | Runs: 2 | Duration: 4s')
    expect(report).toContain('=== Jacks or Better (9/6) ===')
    expect(report).toContain('Avg Actual:  100.54%')
    expect(report).toContain('Run 2: 103.54% | Wagered: 5000 | Returned: 5177 | 1.5s')
    expect(report).toMatch(/Two Pair\s+240\s+\(24\.00%\)/)

    click.mockRestore()
    vi.unstubAllGlobals()
  })
})
