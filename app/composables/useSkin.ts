import { computed, ref } from 'vue'
import { SKINS } from '~/utils/skins'
import type { SkinId } from '~/utils/skins/types'

const SKIN_KEY = 'vp-skin'
const PANELS_KEY = 'vp-skin-panels'

function load(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch { /* storage unavailable: the choice lasts until the page closes */ }
}
/** What a first-time visitor sees */
export const DEFAULT_SKIN: SkinId = 'strip'
const known = (id: string | null): SkinId => id === 'classic' ? id : SKINS.find(s => s.id === id)?.id ?? DEFAULT_SKIN

// One look for the whole app, shared by everything that asks
const skinId = ref<SkinId>(known(load(SKIN_KEY)))
const panelsWanted = ref(load(PANELS_KEY) !== '0')

/** How the machine is dressed. Looks only: nothing here reaches the game or its math. */
export function useSkin() {
  return {
    skinId,
    /** null is Classic */
    skin: computed(() => SKINS.find(s => s.id === skinId.value) ?? null),
    /** Classic always shows its side panels */
    showPanels: computed(() => skinId.value === 'classic' || panelsWanted.value),
    setSkin(id: string) {
      skinId.value = known(id)
      save(SKIN_KEY, skinId.value)
    },
    togglePanels() {
      panelsWanted.value = !panelsWanted.value
      save(PANELS_KEY, panelsWanted.value ? '1' : '0')
    }
  }
}
