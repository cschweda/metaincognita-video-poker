import { nextTick, onMounted, onUnmounted, watch, type Ref, type WatchSource } from 'vue'

const SMALLEST = 0.6
const BIGGEST = 1.3
/** the two side columns and the gaps beside the machine, as game.vue lays them out */
const PANELS = 592
const STACKED = 1100

/** In a skin, sizes the machine so that it fits the window with DEAL in view.
 *  Off (Classic), it leaves the machine alone. */
export function useFitMachine(column: Ref<HTMLElement | null>, on: () => boolean, panels: () => boolean, ...changes: WatchSource[]): void {
  function fit(): void {
    const el = column.value
    if (!el) return
    el.style.removeProperty('zoom')
    const main = el.closest('main')
    if (!on() || !main) return
    const box = el.getBoundingClientRect()
    if (box.height === 0) return
    const above = box.top - main.getBoundingClientRect().top + main.scrollTop
    const tall = (main.clientHeight - above - 12) / box.height
    const wide = window.innerWidth > STACKED
      ? (main.clientWidth - 32 - (panels() ? PANELS : 0)) / box.width
      : 1
    el.style.setProperty('zoom', Math.min(BIGGEST, Math.max(SMALLEST, Math.min(tall, wide))).toFixed(3))
  }
  const later = () => nextTick(fit)
  watch([on, panels, ...changes], later)
  onMounted(() => {
    fit()
    void document.fonts?.ready.then(fit)
    window.addEventListener('resize', fit)
  })
  onUnmounted(() => window.removeEventListener('resize', fit))
}
