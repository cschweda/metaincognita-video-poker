<!-- The room around the machine in a skin: the painted scene behind it, and the
     coins, sparks and banner in front. It only watches the game. Until the draw it
     knows the phase, which cards are face up and which are held, never how good
     they are: reacting to that would give the answer away with hints off. -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useGameStore } from '~/stores/game'
import { formatDollars } from '~/utils/format'
import { Particles } from '~/utils/skins/particles'
import { WORLD, type Skin } from '~/utils/skins/types'
import { winTier, type WinTier } from '~/utils/winTier'

const props = defineProps<{ skin: Skin }>()
const game = useGameStore()

const FURY: Record<WinTier, number> = { loss: 0, push: 0.25, small: 0.7, medium: 1.2, big: 1.7, royal: 2 }
const COINS: Record<WinTier, number> = { loss: 0, push: 0, small: 14, medium: 50, big: 120, royal: 170 }
/** seconds of fireworks */
const FIREWORKS: Record<WinTier, number> = { loss: 0, push: 0, small: 0, medium: 0, big: 3, royal: 8 }
/** below three a second, the limit for people whom flashing can harm */
const FIREWORK_GAP = 0.45

const backEl = ref<HTMLCanvasElement | null>(null)
const frontEl = ref<HTMLCanvasElement | null>(null)
const tier = ref<WinTier | null>(null)
const moving = computed(() => game.phase === 'dealing' || game.phase === 'drawing')
const counted = ref(0)
const banner = computed(() => tier.value === 'big' || tier.value === 'royal')

const particles = new Particles()
const still = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
let picture: HTMLCanvasElement | null = null
let size = { w: 0, h: 0, dpr: 1 }
let frame = 0
let last = 0
let fury = 0
let resultAt = 0
let nextFirework = 0

/** Middle of a card, in the front canvas's own pixels. */
function cardAt(i: number): { x: number, y: number } | null {
  const card = document.querySelectorAll('.machine .card')[i]?.getBoundingClientRect()
  const box = frontEl.value?.getBoundingClientRect()
  if (!card || !box) return null
  return { x: card.left - box.left + card.width / 2, y: card.top - box.top + card.height / 2 }
}
function burst(i: number, n: number, speed: number): void {
  const at = cardAt(i)
  if (at !== null && !still?.matches) particles.burst(at.x, at.y, props.skin.confetti[i % props.skin.confetti.length]!, n, speed)
}

watch(() => game.phase, (phase) => {
  if (phase !== 'result') {
    // whatever was being celebrated ends with the next press
    if (tier.value !== null) particles.clear()
    tier.value = null
    fury = 0
    return
  }
  const won = winTier(game.resultPayout, game.coinsBet, game.resultHandName)
  tier.value = won
  fury = FURY[won]
  resultAt = last
  nextFirework = last
  counted.value = still?.matches ? game.resultPayout : 0
  if (still?.matches) {
    drawAll(0, 0)
    return
  }
  particles.coins(size.w / 2, size.h * 0.75, 420, COINS[won])
  if (COINS[won] > 20) particles.confetti(size.w / 2, size.h * 0.35, size.w, 60, props.skin.confetti)
}, { flush: 'post' })
watch(() => game.faceDown, (now, before) => {
  if (!moving.value) return
  now.forEach((down, i) => {
    if (!down && before[i]) burst(i, 26, 6)
  })
})
watch(() => game.held, (now, before) => {
  if (game.phase !== 'dealt') return
  now.forEach((held, i) => {
    if (held && !before[i]) burst(i, 16, 4)
  })
})

function measure(): void {
  const el = backEl.value
  if (!el || !frontEl.value) return
  size = { w: el.clientWidth, h: el.clientHeight, dpr: Math.min(1.5, window.devicePixelRatio || 1) }
  picture = document.createElement('canvas')
  for (const canvas of [el, frontEl.value, picture]) {
    canvas.width = Math.round(size.w * size.dpr)
    canvas.height = Math.round(size.h * size.dpr)
  }
  const c = picture.getContext('2d')
  if (c) {
    toWorld(c)
    props.skin.paint(c)
  }
  if (still?.matches) drawAll(0, 0)
}
/** The scene covers the window, centered on the machine. */
function toWorld(c: CanvasRenderingContext2D): void {
  const scale = Math.max(size.w / WORLD.w, size.h / 1000) * size.dpr
  c.setTransform(scale, 0, 0, scale, size.w * size.dpr / 2 - 640 * scale, 130 * scale)
}

function drawAll(t: number, dt: number): void {
  const back = backEl.value?.getContext('2d')
  const front = frontEl.value?.getContext('2d')
  if (!back || !front || !picture || picture.width === 0) return
  back.setTransform(1, 0, 0, 1, 0, 0)
  back.drawImage(picture, 0, 0)
  toWorld(back)
  props.skin.draw(back, t, fury)
  front.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
  front.clearRect(0, 0, size.w, size.h)
  if (dt === 0) return
  particles.step(dt, size.h + 20)
  particles.draw(front, t)
}

function celebrate(t: number): void {
  const won = tier.value
  if (won === null) return
  if (banner.value) {
    const share = Math.min(1, (t - resultAt) / (won === 'royal' ? 3 : 1.5))
    counted.value = Math.round(game.resultPayout * share)
  }
  if (t - resultAt < FIREWORKS[won] && t >= nextFirework) {
    nextFirework = t + FIREWORK_GAP
    const color = props.skin.confetti[Math.floor(Math.random() * props.skin.confetti.length)]!
    particles.burst(size.w * (0.1 + Math.random() * 0.8), size.h * (0.1 + Math.random() * 0.4), color, 34, 6)
  }
}

function tick(ms: number): void {
  const t = ms / 1000
  const dt = Math.min(3, Math.max(0.1, (t - last) * 60))
  last = t
  celebrate(t)
  drawAll(t, dt)
  // a big win keeps the room lit longer than a small one
  fury = Math.max(0, fury - 0.0055 * dt)
  frame = requestAnimationFrame(tick)
}
function run(): void {
  cancelAnimationFrame(frame)
  particles.clear()
  if (still?.matches) drawAll(0, 0)
  else frame = requestAnimationFrame(tick)
}

watch(() => props.skin, measure)
onMounted(() => {
  last = performance.now() / 1000
  measure()
  run()
  window.addEventListener('resize', measure)
  still?.addEventListener('change', run)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  window.removeEventListener('resize', measure)
  still?.removeEventListener('change', run)
})
</script>

<template>
  <div
    class="scene scene--back"
    :class="{ 'is-moving': moving, 'is-up': tier !== null && tier !== 'loss' && tier !== 'push', 'is-down': tier === 'loss' }"
    aria-hidden="true"
    data-test="skin-scene"
  >
    <div class="scene__box">
      <canvas ref="backEl" />
      <i class="scene__beams" />
      <i class="scene__up" />
      <i class="scene__down" />
    </div>
  </div>
  <div
    class="scene scene--front"
    aria-hidden="true"
  >
    <div class="scene__box">
      <canvas ref="frontEl" />
      <div
        v-if="banner"
        class="scene__banner"
        :class="{ 'scene__banner--royal': tier === 'royal' }"
        data-test="win-banner"
      >
        <span>{{ game.resultHandName }}</span>
        <strong>${{ formatDollars(counted, game.denomination) }}</strong>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Zero-height and sticky: it stays put while the page scrolls under the app's bar */
.scene { position: sticky; top: 0; height: 0; pointer-events: none; }
.scene--back { z-index: 0; }
.scene--front { z-index: 3; }
.scene__box { position: absolute; inset: 0 0 auto; height: calc(100vh - 72px); overflow: hidden; }
canvas { display: block; width: 100%; height: 100%; }
i { position: absolute; inset: 0; opacity: 0; }
.scene__beams {
  inset: auto; left: 50%; top: 46%; width: 2700px; height: 2700px; margin: -1350px; border-radius: 50%;
  background: repeating-conic-gradient(var(--sk-beam) 0 8deg, #0000 14deg 24deg, #fff8 30deg, #0000 36deg 45deg);
  mask: radial-gradient(#000 20%, #0000 70%);
  transition: opacity 0.35s;
}
.is-moving .scene__beams { opacity: 0.5; }
.scene__up { background: radial-gradient(circle at 50% 46%, #fff2a8, var(--sk-beam) 30%, #0000 68%); }
.scene__down { background: #05020f; }
.is-up .scene__up { opacity: 0.3; }
.is-down .scene__down { opacity: 0.25; }
.scene__banner {
  position: absolute; left: 50%; top: 9%; transform: translateX(-50%); display: grid; gap: 4px; text-align: center; white-space: nowrap;
  padding: 14px 40px; border-radius: 22px; border: 5px solid #ffe08a; background: var(--sk-banner); box-shadow: 0 0 60px var(--sk-beam), 0 12px 40px #000a;
  color: #fff; font: 400 clamp(1.1rem, 3.4vw, 2.2rem)/1.1 var(--sk-font); text-shadow: 0 3px 0 #0008;
}
.scene__banner strong { font-weight: 400; font-size: 1.7em; color: #ffe65a; font-variant-numeric: tabular-nums; }
.scene__banner--royal { font-size: clamp(1.4rem, 6vw, 4.2rem); }
@media (prefers-reduced-motion: no-preference) {
  .scene__beams { animation: turn 14s linear infinite paused; }
  .is-moving .scene__beams { animation-play-state: running; }
  .is-up .scene__up { animation: up 2.2s ease-out both; }
  .is-down .scene__down { animation: down 1.2s ease-out both; }
  .scene__banner { animation: arrive 0.4s ease-out both, leave 0.5s 5s ease-in forwards; }
  .scene__banner--royal { animation: arrive 0.5s ease-out both, leave 0.6s 9s ease-in forwards; }
}
@keyframes turn { to { transform: rotate(360deg); } }
@keyframes up { 0% { opacity: 0; } 14% { opacity: 0.7; } 100% { opacity: 0; } }
@keyframes down { 0% { opacity: 0; } 30% { opacity: 0.35; } 100% { opacity: 0; } }
@keyframes arrive { from { transform: translateX(-50%) scale(0.4); opacity: 0; } to { transform: translateX(-50%) scale(1); opacity: 1; } }
@keyframes leave { to { opacity: 0; } }
</style>
