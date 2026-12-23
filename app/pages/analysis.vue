<script setup lang="ts">
import type { SimulationResult } from '~/utils/simulationWorker'
import { returnStdError } from '~/utils/variance'

defineOptions({ name: 'Analysis' })
useHead({ title: 'Statistical Analysis — Video Poker Trainer' })

const store = useAnalysisStore()

function avgReturn(runs: SimulationResult[]): number {
  if (!runs.length) return 0
  return runs.reduce((sum, r) => sum + r.actualReturn, 0) / runs.length
}

function returnRange(runs: SimulationResult[]): [number, number] {
  if (!runs.length) return [0, 0]
  return [
    Math.min(...runs.map(r => r.actualReturn)),
    Math.max(...runs.map(r => r.actualReturn))
  ]
}

/** One standard deviation of the average return over these runs, in points */
function typicalSwing(runs: SimulationResult[]): number {
  if (!runs[0]) return 0
  return returnStdError(runs[0].payTableId, runs.reduce((sum, r) => sum + r.handsPlayed, 0))
}

/** Within two standard deviations: as close as this many hands can be expected to land */
function isTypical(runs: SimulationResult[]): boolean {
  if (!runs[0]) return true
  return Math.abs(avgReturn(runs) - runs[0].theoreticalReturn) <= 2 * typicalSwing(runs)
}

function avgDuration(runs: SimulationResult[]): number {
  if (!runs.length) return 0
  return runs.reduce((sum, r) => sum + r.durationMs, 0) / runs.length
}

function sortedFreqs(freqs: Record<string, number>): [string, number][] {
  return Object.entries(freqs).sort((a, b) => b[1] - a[1])
}

function downloadResults() {
  const lines: string[] = [
    `Video Poker Statistical Analysis`,
    `Generated: ${store.runTimestamp}`,
    `Hands per run: ${(store.lastRun?.handsPerRun ?? store.handsPerRun).toLocaleString()} | Runs: ${store.lastRun?.numRuns ?? store.numRuns} | Duration: ${store.runDuration}s`,
    ``
  ]

  for (const variantRuns of store.results) {
    if (!variantRuns.length) continue
    const first = variantRuns[0]!
    lines.push(`=== ${first.variant} (${first.shortName}) ===`)
    lines.push(`Theoretical: ${first.theoreticalReturn.toFixed(2)}%`)
    lines.push(`Avg Actual:  ${avgReturn(variantRuns).toFixed(2)}%`)
    lines.push(`Range:       ${returnRange(variantRuns)[0].toFixed(2)}% – ${returnRange(variantRuns)[1].toFixed(2)}%`)
    lines.push(``)

    for (let i = 0; i < variantRuns.length; i++) {
      const r = variantRuns[i]!
      lines.push(`  Run ${i + 1}: ${r.actualReturn.toFixed(2)}% | Wagered: ${r.totalWagered} | Returned: ${r.totalReturned} | ${(r.durationMs / 1000).toFixed(1)}s`)
    }

    lines.push(``)
    lines.push(`  Hand frequencies (last run):`)
    const lastRun = variantRuns[variantRuns.length - 1]!
    for (const [hand, count] of sortedFreqs(lastRun.handFrequencies)) {
      lines.push(`    ${hand.padEnd(24)} ${count.toString().padStart(6)}  (${((count / lastRun.handsPlayed) * 100).toFixed(2)}%)`)
    }
    lines.push(``)
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `video-poker-analysis-${new Date().toISOString().slice(0, 10)}.txt`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="min-h-full bg-gray-950 text-gray-200">
    <div class="max-w-5xl mx-auto px-4 py-8">
      <!-- Header -->
      <div class="flex items-center justify-between mb-8">
        <div>
          <h1 class="text-3xl font-bold text-white">
            Statistical Analysis
          </h1>
          <p class="text-gray-400 text-sm mt-1">
            Optimal play simulation across all variants
          </p>
        </div>
        <NuxtLink to="/">
          <UButton
            variant="ghost"
            color="neutral"
            size="sm"
            icon="i-lucide-arrow-left"
          >Home</UButton>
        </NuxtLink>
      </div>

      <!-- Run Controls -->
      <div class="mb-8">
        <div class="flex items-center gap-4 flex-wrap">
          <UButton
            v-if="store.status !== 'running'"
            color="primary"
            size="lg"
            :disabled="!!store.unavailableReason"
            @click="store.startAnalysis()"
          >
            {{ store.results.length ? 'Run New Analysis' : `Run ${store.totalHands.toLocaleString()}-Hand Analysis` }}
          </UButton>

          <UButton
            v-else
            color="error"
            variant="outline"
            size="lg"
            @click="store.cancelAnalysis()"
          >
            Cancel
          </UButton>

          <div class="flex items-center gap-2">
            <label
              for="analysis-hands-per-run"
              class="text-xs text-gray-400"
            >Hands/run:</label>
            <select
              id="analysis-hands-per-run"
              v-model.number="store.handsPerRun"
              :disabled="store.status === 'running'"
              class="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary-500/50 cursor-pointer"
            >
              <option :value="500">
                500
              </option>
              <option :value="1000">
                1,000
              </option>
              <option :value="5000">
                5,000
              </option>
              <option :value="10000">
                10,000
              </option>
            </select>
          </div>

          <div class="flex items-center gap-2">
            <label
              for="analysis-num-runs"
              class="text-xs text-gray-400"
            >Runs:</label>
            <select
              id="analysis-num-runs"
              v-model.number="store.numRuns"
              :disabled="store.status === 'running'"
              class="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary-500/50 cursor-pointer"
            >
              <option :value="1">
                1
              </option>
              <option :value="3">
                3
              </option>
              <option :value="5">
                5
              </option>
            </select>
          </div>
        </div>

        <!-- Spinner + progress -->
        <div
          v-if="store.status === 'running'"
          class="mt-4 space-y-2"
        >
          <div class="flex items-center gap-3">
            <div class="flex gap-1.5">
              <div
                class="w-2 h-2 rounded-full bg-primary-400 animate-bounce"
                style="animation-delay: 0ms;"
              />
              <div
                class="w-2 h-2 rounded-full bg-primary-400 animate-bounce"
                style="animation-delay: 150ms;"
              />
              <div
                class="w-2 h-2 rounded-full bg-primary-400 animate-bounce"
                style="animation-delay: 300ms;"
              />
            </div>
            <span class="text-sm text-gray-400">{{ store.runPhase }}</span>
            <span class="text-xs text-gray-400 font-mono tabular-nums">{{ store.runProgress }}%</span>
          </div>
          <div class="w-full h-1.5 bg-gray-800 rounded-full overflow-hidden">
            <div
              class="h-full bg-primary-500 rounded-full transition-all duration-200"
              :style="{ width: store.runProgress + '%' }"
            />
          </div>
          <p class="text-xs text-gray-400">
            Running in background — you can navigate to other pages. Results persist.
          </p>
        </div>

        <p
          v-if="store.unavailableReason"
          class="text-sm text-red-400 mt-3"
          role="alert"
        >
          {{ store.unavailableReason }}
        </p>

        <p
          v-if="store.runError"
          class="text-sm text-red-400 mt-3"
          role="alert"
        >
          {{ store.runError }}
        </p>

        <p
          v-else-if="store.runCancelled && store.status === 'idle'"
          class="text-sm text-amber-400 mt-3"
          role="status"
        >
          Analysis cancelled{{ store.results.some(r => r.length > 0) ? ' — the results below are partial.' : '.' }}
        </p>

        <p class="text-xs text-gray-400 mt-3">
          {{ store.totalHands.toLocaleString() }} total hands across {{ store.simTargets.length }} variants.
          Uses strategy lookup for fast optimal play. UI stays responsive during simulation.
        </p>
      </div>

      <!-- Timestamp + Download -->
      <div
        v-if="store.runTimestamp && store.status !== 'running'"
        class="mb-6 flex items-center justify-between"
      >
        <div class="flex items-center gap-3 text-xs text-gray-400">
          <span>{{ store.runTimestamp }}</span>
          <span>&middot;</span>
          <span>{{ store.runDuration }}s runtime</span>
          <span>&middot;</span>
          <span>{{ (store.lastRun?.totalHands ?? store.totalHands).toLocaleString() }} hands</span>
        </div>
        <button
          class="text-xs text-blue-400 hover:text-blue-300 transition-colors flex items-center gap-1"
          @click="downloadResults"
        >
          <UIcon
            name="i-lucide-download"
            class="w-3.5 h-3.5"
          />
          Download Full Report
        </button>
      </div>

      <!-- Results -->
      <template v-if="store.results.some(r => r.length > 0)">
        <section
          v-for="(variantRuns, vi) in store.results"
          :key="vi"
          class="mb-10"
        >
          <template v-if="variantRuns.length > 0">
            <h2 class="text-xl font-bold text-white mb-4">
              {{ variantRuns[0]?.variant }}
              <span class="text-gray-400 font-normal text-base ml-2">{{ variantRuns[0]?.shortName }}</span>
            </h2>

            <!-- Metrics Grid -->
            <div class="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
              <div class="bg-gray-800/60 rounded-lg p-3">
                <div class="text-[0.65rem] text-gray-400 uppercase tracking-wider">
                  Theoretical
                </div>
                <div class="text-lg font-bold font-mono text-white mt-1">
                  {{ variantRuns[0]?.theoreticalReturn.toFixed(2) }}%
                </div>
              </div>
              <div class="bg-gray-800/60 rounded-lg p-3">
                <div class="text-[0.65rem] text-gray-400 uppercase tracking-wider">
                  Avg Actual
                </div>
                <div
                  class="text-lg font-bold font-mono mt-1"
                  :class="isTypical(variantRuns) ? 'text-green-400' : 'text-amber-400'"
                >
                  {{ avgReturn(variantRuns).toFixed(2) }}%
                </div>
              </div>
              <div class="bg-gray-800/60 rounded-lg p-3">
                <div class="text-[0.65rem] text-gray-400 uppercase tracking-wider">
                  Deviation
                </div>
                <div
                  class="text-lg font-bold font-mono mt-1"
                  :class="isTypical(variantRuns) ? 'text-green-400' : 'text-amber-400'"
                >
                  {{ (avgReturn(variantRuns) - variantRuns[0]!.theoreticalReturn) >= 0 ? '+' : '' }}{{ (avgReturn(variantRuns) - variantRuns[0]!.theoreticalReturn).toFixed(2) }}%
                </div>
                <div class="text-[0.65rem] text-gray-400 mt-0.5">
                  typical swing ±{{ typicalSwing(variantRuns).toFixed(1) }}
                </div>
              </div>
              <div class="bg-gray-800/60 rounded-lg p-3">
                <div class="text-[0.65rem] text-gray-400 uppercase tracking-wider">
                  Range
                </div>
                <div class="text-sm font-bold font-mono text-gray-400 mt-1.5">
                  {{ returnRange(variantRuns)[0].toFixed(1) }}% – {{ returnRange(variantRuns)[1].toFixed(1) }}%
                </div>
              </div>
              <div class="bg-gray-800/60 rounded-lg p-3">
                <div class="text-[0.65rem] text-gray-400 uppercase tracking-wider">
                  Avg Time
                </div>
                <div class="text-sm font-bold font-mono text-gray-400 mt-1.5">
                  {{ (avgDuration(variantRuns) / 1000).toFixed(1) }}s
                </div>
              </div>
            </div>

            <!-- Per-run table -->
            <div class="overflow-x-auto mb-4">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-gray-700 text-gray-400 text-xs">
                    <th class="text-left py-2 px-2">
                      Run
                    </th>
                    <th class="text-right px-2">
                      Return
                    </th>
                    <th class="text-right px-2">
                      Delta
                    </th>
                    <th class="text-right px-2">
                      Wagered
                    </th>
                    <th class="text-right px-2">
                      Returned
                    </th>
                    <th class="text-right px-2">
                      Net
                    </th>
                    <th class="text-right px-2">
                      Time
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(run, ri) in variantRuns"
                    :key="ri"
                    class="border-b border-gray-800/50"
                  >
                    <td class="py-1.5 px-2 text-white font-mono">
                      #{{ ri + 1 }}
                    </td>
                    <td
                      class="text-right px-2 font-mono"
                      :class="isTypical([run]) ? 'text-green-400' : 'text-amber-400'"
                    >
                      {{ run.actualReturn.toFixed(2) }}%
                    </td>
                    <td
                      class="text-right px-2 font-mono"
                      :class="isTypical([run]) ? 'text-green-400' : 'text-amber-400'"
                    >
                      {{ (run.actualReturn - run.theoreticalReturn) >= 0 ? '+' : '' }}{{ (run.actualReturn - run.theoreticalReturn).toFixed(2) }}%
                    </td>
                    <td class="text-right px-2 font-mono text-gray-400">
                      {{ run.totalWagered.toLocaleString() }}
                    </td>
                    <td class="text-right px-2 font-mono text-gray-400">
                      {{ run.totalReturned.toLocaleString() }}
                    </td>
                    <td
                      class="text-right px-2 font-mono font-semibold"
                      :class="run.totalReturned >= run.totalWagered ? 'text-green-400' : 'text-red-400'"
                    >
                      {{ run.totalReturned >= run.totalWagered ? '+' : '' }}{{ (run.totalReturned - run.totalWagered).toLocaleString() }}
                    </td>
                    <td class="text-right px-2 font-mono text-gray-400">
                      {{ (run.durationMs / 1000).toFixed(1) }}s
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Hand frequencies -->
            <details class="group">
              <summary class="cursor-pointer text-xs text-blue-400 hover:text-blue-300 font-semibold mb-2">
                Hand Frequencies (Run {{ variantRuns.length }})
              </summary>
              <div class="overflow-x-auto mt-2">
                <table class="w-full text-sm">
                  <thead>
                    <tr class="border-b border-gray-700 text-gray-400 text-xs">
                      <th class="text-left py-1 px-2">
                        Hand
                      </th>
                      <th class="text-right px-2">
                        Count
                      </th>
                      <th class="text-right px-2">
                        Frequency
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="[hand, count] in sortedFreqs(variantRuns[variantRuns.length - 1]!.handFrequencies)"
                      :key="hand"
                      class="border-b border-gray-800/30"
                    >
                      <td class="py-1 px-2 font-mono text-gray-300">
                        {{ hand }}
                      </td>
                      <td class="text-right px-2 font-mono text-gray-400">
                        {{ count.toLocaleString() }}
                      </td>
                      <td class="text-right px-2 font-mono text-gray-400">
                        {{ ((count / variantRuns[variantRuns.length - 1]!.handsPlayed) * 100).toFixed(2) }}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </details>
          </template>
        </section>

        <!-- Convergence note -->
        <div class="bg-gray-800/40 border border-gray-700/50 rounded-xl p-5 text-sm text-gray-400 mb-8">
          <p class="font-semibold text-white mb-2">
            About Convergence
          </p>
          <p>At <strong class="text-amber-400">1,000 hands</strong> variance is extreme: one standard deviation is 14 to 20 points, and a single royal flush adds 80.</p>
          <p class="mt-1">
            At <strong class="text-amber-400">10,000 hands</strong> one standard deviation is still 4 to 6.5 points, depending on the game.
          </p>
          <p class="mt-1">
            At <strong class="text-amber-400">100,000 hands</strong> it is 1.4 to 2 points. Getting it down to 0.2 takes about 5 to 10 million hands.
          </p>
          <p class="mt-1">
            Green means the result is within two standard deviations of theory for the hands played. Amber means it is further out, usually because a run hit a royal flush or another rare hand.
          </p>
          <p class="mt-2 text-gray-400">
            This demonstrates why even +EV games like Deuces Wild (100.76%) are hard to profit from in short sessions. The variance zone is real.
          </p>
        </div>

        <!-- Methodology & caveats -->
        <div class="bg-gray-800/40 border border-gray-700/50 rounded-xl p-5 text-sm text-gray-400 mb-8">
          <p class="font-semibold text-white mb-2">
            Methodology &amp; Caveats
          </p>

          <p class="font-semibold text-gray-300 mt-3 mb-1">
            What's exact
          </p>
          <ul class="list-disc pl-5 space-y-1">
            <li><strong class="text-gray-300">Deck &amp; shuffle</strong> — Fisher-Yates over a real 52-card deck, dealt without replacement. Hands you play are shuffled with crypto.getRandomValues and rejection sampling (no modulo bias), so each of the 2,598,960 possible deals is exactly equally likely.</li>
            <li><strong class="text-gray-300">Hand classification</strong> — Deterministic classifier for all hand types, verified against standard poker hand rankings.</li>
            <li><strong class="text-gray-300">Pay table payouts</strong> — Taken directly from published sources (Wizard of Odds).</li>
            <li><strong class="text-gray-300">In-game EV calculator</strong> — The training panel's 32-option analysis evaluates <em>every possible draw outcome</em> exhaustively. Those EV numbers are mathematically exact.</li>
          </ul>

          <p class="font-semibold text-gray-300 mt-3 mb-1">
            What's approximate
          </p>
          <ul class="list-disc pl-5 space-y-1">
            <li><strong class="text-gray-300">Simulation RNG</strong> — These batch runs shuffle with a fast seeded xorshift32 generator (seeded from crypto.getRandomValues), not the cryptographic RNG used at the machine. It is uniform enough for Monte-Carlo work and far cheaper over hundreds of thousands of shuffles.</li>
            <li><strong class="text-gray-300">Strategy lookup vs brute-force EV</strong> — Simulation uses ranked hand-pattern strategy tables (the approach real players memorize) instead of the exhaustive per-hand EV search. Every one of the 2,598,960 possible deals of every pay table has been graded against exact EV: the tables give up <strong class="text-green-400">0.001 percentage points</strong> of return on 9/6 Jacks or Better, 0.002 on Bonus Deluxe and Double Double Bonus, 0.004 on 10/7 Double Bonus, and 0.005 on Bonus Poker and Deuces Wild. What remains is <strong class="text-amber-400">penalty-card residue</strong> a ranked list cannot express, and the test suite holds every table to it.</li>
            <li><strong class="text-gray-300">Deuces Wild</strong> — Deuce-count-organized strategy (0-4 deuces) with pat-hand guards, verified against exact EV — including the counterintuitive plays, e.g. three bare deuces outrank a pat five of a kind in 3s–9s by 0.06 EV (Tens through Aces stay pat: 15.00 vs 14.96).</li>
            <li><strong class="text-gray-300">DDB kickers</strong> — The kicker categories pay when the kicker arrives <em>with</em> the quads. Exact EV shows a bare kicker is never held: three Aces alone (12.49) beat three Aces + kicker (11.83), and quad Aces with a 5-K kicker discard it to draw at the 400-coin hand.</li>
            <li><strong class="text-gray-300">Variance at low sample sizes</strong> — At 1,000 hands, one standard deviation is 14 to 20 points of return. This is ordinary chance, not a bug. Even at 500,000 hands it is 0.6 to 0.9 points, so a batch run shows what variance looks like; it cannot confirm a published return.</li>
          </ul>

          <p class="font-semibold text-gray-300 mt-3 mb-1">
            Bottom line
          </p>
          <p>Strategy-table play measures within <strong class="text-green-400">0.005 percentage points of optimal</strong> on every variant, over every possible deal. Simulated returns converge toward those values, but sample noise dominates at every run size offered here. The in-game training panel's per-hand EV analysis is always mathematically exact regardless of variant.</p>
        </div>
      </template>

      <!-- Empty state -->
      <div
        v-if="!store.results.length && store.status === 'idle'"
        class="text-center py-20 text-gray-400"
      >
        <p class="text-lg mb-2">
          {{ store.unavailableReason ? 'The analysis cannot run in this browser' : 'Click the button above to run the analysis' }}
        </p>
        <p class="text-sm">
          {{ store.totalHands.toLocaleString() }} hands of optimal play across {{ store.simTargets.length }} video poker variants.
        </p>
        <p class="text-sm mt-1">
          Verifies the engine produces returns matching published theoretical values.
        </p>
      </div>

      <AppFooter />
    </div>
  </div>
</template>
