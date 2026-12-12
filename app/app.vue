<script setup lang="ts">
useHead({
  meta: [
    { name: 'viewport', content: 'width=device-width, initial-scale=1' }
  ],
  link: [
    { rel: 'icon', href: '/favicon.ico' }
  ],
  htmlAttrs: {
    lang: 'en'
  }
})

// Sessions live in memory only, so a reload or closed tab discards the whole
// hand history. Ask the browser to confirm once there is something to lose.
const game = useGameStore()

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (game.stats.handsPlayed === 0 && game.phase === 'idle') return
  e.preventDefault()
  // Chromium still requires the legacy flag to show the prompt
  e.returnValue = true
}

onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
onUnmounted(() => window.removeEventListener('beforeunload', onBeforeUnload))
</script>

<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
