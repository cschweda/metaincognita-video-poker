import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// The two statistical suites dominate the runtime (~100s: 50k-shuffle
// chi-squared runs and the 60k-hand-per-variant strategy tripwire). They run
// in the `statistical` project; everything else is the `fast` project for a
// sub-5s dev loop via `pnpm test:fast`. `pnpm test` still runs both.
const STATISTICAL_SUITES = ['tests/shuffle.test.ts', 'tests/strategyLookup.test.ts', 'tests/strategyExactEv.test.ts', 'tests/classifierIdentity.test.ts']

const shared = {
  // Compiles the SFCs the component tests mount. The default environment stays
  // `node` — the logic tests are the bulk of the suite and do not need a DOM;
  // the few component tests opt in with a `@vitest-environment happy-dom` docblock.
  plugins: [vue()],
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./app', import.meta.url))
    }
  }
}

export default defineConfig({
  ...shared,
  test: {
    // The statistical shuffle tests run 50k shuffles each — well over the
    // 5s default on slower CI runners
    testTimeout: 60_000,
    coverage: {
      include: ['app/**/*.{ts,vue}'],
      // Floors a few points under the measured figures (96 / 90 / 93 / 98 in
      // December 2026, once the components and pages had tests). `pnpm
      // test:coverage` fails below them; raise them as coverage rises.
      thresholds: {
        statements: 92,
        branches: 85,
        functions: 88,
        lines: 94
      }
    },
    projects: [
      {
        ...shared,
        test: {
          name: 'fast',
          include: ['tests/**/*.test.ts'],
          exclude: STATISTICAL_SUITES,
          testTimeout: 60_000
        }
      },
      {
        ...shared,
        test: {
          name: 'statistical',
          include: STATISTICAL_SUITES,
          testTimeout: 300_000
        }
      }
    ]
  }
})
