import { defineStore } from 'pinia'
import { ref } from 'vue'
import { PAY_TABLES } from '~/utils/payTables'
import { followsFrom, TROPHIES } from '~/utils/trophies'

export const TROPHY_KEY = 'vp-trophies'

const known = (raw: unknown, allowed: readonly string[]): string[] =>
  Array.isArray(raw) ? allowed.filter(id => raw.includes(id)) : []

function load(): { tables: string[], earned: string[] } {
  try {
    const raw = JSON.parse(localStorage.getItem(TROPHY_KEY) ?? '{}') as Record<string, unknown> | null
    return { tables: known(raw?.tables, Object.keys(PAY_TABLES)), earned: known(raw?.earned, TROPHIES.map(t => t.id)) }
  } catch {
    return { tables: [], earned: [] }
  }
}

/** The trophy shelf. Saved apart from the session, so a new one doesn't take them away. */
export const useTrophyStore = defineStore('trophies', () => {
  const saved = load()
  /** pay tables played at least once */
  const tables = ref(saved.tables)
  const earned = ref(saved.earned)
  /** earned, but not shown to the player yet */
  const waiting = ref<string[]>([])

  function save(): void {
    try {
      localStorage.setItem(TROPHY_KEY, JSON.stringify({ tables: tables.value, earned: earned.value }))
    } catch { /* storage unavailable: they last until the page closes */ }
  }
  /** Another tab may have earned some since: keep those, or saving would drop them. */
  function merge(): void {
    const now = load()
    tables.value = [...new Set([...tables.value, ...now.tables])]
    earned.value = [...new Set([...earned.value, ...now.earned])]
  }
  function settle(ids: string[]): void {
    merge()
    const fresh = [...new Set([...ids, ...followsFrom(tables.value, [...earned.value, ...ids])])].filter(id => !earned.value.includes(id))
    earned.value.push(...fresh)
    waiting.value.push(...fresh)
    save()
  }
  function earn(id: string): void {
    if (!earned.value.includes(id) && TROPHIES.some(t => t.id === id)) settle([id])
  }
  function played(payTableId: string): void {
    if (tables.value.includes(payTableId) || !PAY_TABLES[payTableId]) return
    tables.value.push(payTableId)
    settle([])
  }
  function clearAll(): void {
    tables.value = []
    earned.value = []
    waiting.value = []
    save()
  }
  return { tables, earned, waiting, earn, played, clearAll }
})
