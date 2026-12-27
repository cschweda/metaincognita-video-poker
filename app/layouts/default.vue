<script setup lang="ts">
import { initCasinoAudio, setOnFloor } from '~/utils/casinoAudio'

const route = useRoute()
// The casino is around you on the setup page and at the machine, not on the reading pages.
watch(() => route.path, path => setOnFloor(/^\/(game\/?)?$/.test(path)), { immediate: true })

// <main> scrolls, not the window, so the browser doesn't take a new page to its top
const main = ref<HTMLElement | null>(null)
watch(() => route.path, () => {
  if (main.value) main.value.scrollTop = 0
}, { flush: 'post' })

let stopAudio = (): void => {}
onMounted(() => {
  stopAudio = initCasinoAudio()
})
onUnmounted(() => {
  stopAudio()
  setOnFloor(false)
})
</script>

<template>
  <div class="h-screen flex flex-col bg-gray-950 text-white">
    <!-- Slim top status bar — the suite chrome this app was missing. The hub
         exit is pinned to its far left on EVERY route, this app's own index
         included, and is never gated behind a v-if: prominence is the point.
         The "Machines" link beside it only goes back to this app's own setup page;
         a session in progress waits there, behind Resume Session. -->
    <nav
      aria-label="App"
      class="h-9 shrink-0 flex items-center gap-2 px-3 bg-gray-900 border-b border-gray-800"
    >
      <AppHubLink />
      <span
        class="h-4 w-px bg-gray-800"
        aria-hidden="true"
      />
      <NuxtLink
        v-if="route.path !== '/'"
        to="/"
        class="flex h-full items-center gap-1 text-xs text-gray-400 hover:text-gray-200 transition-colors"
        aria-label="Machines: back to machine selection"
        data-test="machines-link"
      >
        <UIcon
          name="i-lucide-arrow-left"
          class="w-3.5 h-3.5"
        />
        Machines
      </NuxtLink>
      <span
        v-else
        class="text-xs text-gray-400"
      >
        <span class="text-primary-400">Video Poker</span><span class="sr-only sm:not-sr-only"> Trainer</span>
      </span>
      <SoundSwitches class="ml-auto" />
    </nav>

    <main
      ref="main"
      class="flex-1 min-h-0 overflow-y-auto"
    >
      <slot />
    </main>

    <AppFooter />
    <TrophyToast />
  </div>
</template>
