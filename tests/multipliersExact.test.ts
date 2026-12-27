// Sums every one of the 2,598,960 deals, played its best way, on each machine.
import { describe, expect, it } from 'vitest'
import { EXACT } from '../app/utils/multipliers'
import { PAY_TABLES } from '../app/utils/payTables'
import { buildTables, evAllMasks, N5 } from './helpers/exactEv'

describe('what dealt winners are worth', () => {
  it.each(Object.keys(PAY_TABLES))('%s', (id) => {
    const t = buildTables(PAY_TABLES[id]!)
    const out = new Float64Array(32)
    let all = 0
    let dealtWinners = 0
    for (let a = 0; a < 48; a++) for (let b = a + 1; b < 49; b++) for (let c = b + 1; c < 50; c++) for (let d = c + 1; d < 51; d++) for (let e = d + 1; e < 52; e++) {
      evAllMasks(t, [a, b, c, d, e], out)
      let best = 0
      for (let i = 0; i < 32; i++) if (out[i]! > best) best = out[i]!
      all += best
      if (out[31]! > 0) dealtWinners += best
    }
    expect(all / N5).toBeCloseTo(EXACT[id]![0], 5)
    expect(dealtWinners / N5).toBeCloseTo(EXACT[id]![1], 5)
  })
})
