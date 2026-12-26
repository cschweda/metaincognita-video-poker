import { nextTick, onMounted, onUnmounted, watch, type Ref, type WatchSource } from 'vue'

const SMALLEST = 0.6
/** the two side columns and the gaps beside the machine, as game.vue lays them out */
const PANELS = 592
const STACKED = 1100

/** Sizes the machine so that it fits the window with DEAL in view, growing no
 *  bigger than `biggest`: Classic keeps its own size and only ever shrinks. */
export function useFitMachine(column: Ref<HTMLElement | null>, biggest: () => number, panels: () => boolean, ...changes: WatchSource[]): void {
  function fit(): void {
    const el = column.value
    if (!el) return
    el.style.removeProperty('zoom')
    const main = el.closest('main')
    if (!main) return
    const box = el.getBoundingClientRect()
    if (box.height === 0) return
    const above = box.top - main.getBoundingClientRect().top + main.scrollTop
    const tall = (main.clientHeight - above - 12) / box.height
    const wide = window.innerWidth > STACKED
      ? (main.clientWidth - 32 - (panels() ? PANELS : 0)) / box.width
      : 1
    el.style.setProperty('zoom', Math.min(biggest(), Math.max(SMALLEST, Math.min(tall, wide))).toFixed(3))
  }
  const later = () => nextTick(fit)
  watch([biggest, panels, ...changes], later)
  onMounted(() => {
    fit()
    void document.fonts?.ready.then(fit)
    window.addEventListener('resize', fit)
  })
  onUnmounted(() => window.removeEventListener('resize', fit))
}
