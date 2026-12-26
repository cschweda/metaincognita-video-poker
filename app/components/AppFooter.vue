<!-- The bottom bar, fixed under every page like the one in metaincognita-slots. The
     layout owns it; pages carry no footer of their own. Stats and Story open over
     whatever page you are on. -->
<script setup lang="ts">
const route = useRoute()
const statsOpen = ref(false)
const storyOpen = ref(false)

const ITEM = 'flex h-full items-center gap-1.5 text-xs transition-colors text-gray-400 hover:text-gray-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-400'
const current = (to: string) => route.path.replace(/(.)\/$/, '$1') === to
const linkProps = (to: string) => ({
  to,
  'class': [ITEM, { 'text-primary-400!': current(to) }],
  'aria-current': current(to) ? 'page' as const : undefined
})
</script>

<template>
  <nav
    aria-label="Pages"
    class="h-9 shrink-0 flex items-center justify-between gap-3 px-3 bg-gray-900 border-t border-gray-800"
  >
    <div class="flex h-full items-center gap-4 max-sm:gap-3">
      <NuxtLink v-bind="linkProps('/game')">
        <UIcon
          name="i-lucide-spade"
          class="w-3.5 h-3.5 max-sm:hidden"
        />
        Game
      </NuxtLink>
      <NuxtLink v-bind="linkProps('/history')">
        <UIcon
          name="i-lucide-scroll-text"
          class="w-3.5 h-3.5 max-sm:hidden"
        />
        History
      </NuxtLink>
      <button
        type="button"
        :class="ITEM"
        aria-haspopup="dialog"
        data-test="open-stats"
        @click="statsOpen = true"
      >
        <UIcon
          name="i-lucide-chart-column"
          class="w-3.5 h-3.5 max-sm:hidden"
        />
        Stats
      </button>
      <button
        type="button"
        :class="ITEM"
        aria-haspopup="dialog"
        data-test="open-story"
        @click="storyOpen = true"
      >
        <UIcon
          name="i-lucide-landmark"
          class="w-3.5 h-3.5 max-sm:hidden"
        />
        Story
      </button>
      <NuxtLink v-bind="linkProps('/analysis')">
        <UIcon
          name="i-lucide-flask-conical"
          class="w-3.5 h-3.5 max-sm:hidden"
        />
        Lab
      </NuxtLink>
      <NuxtLink v-bind="linkProps('/trophies')">
        <UIcon
          name="i-lucide-trophy"
          class="w-3.5 h-3.5 max-sm:hidden"
        />
        Trophies
      </NuxtLink>
    </div>
    <div class="flex h-full items-center gap-3 min-w-0">
      <!-- the Lab reports its own run -->
      <AnalysisStatus v-if="!current('/analysis')" />
      <span class="text-[10px] text-gray-400 max-md:sr-only">Play money only</span>
      <a
        href="https://github.com/cschweda/metaincognita-video-poker"
        target="_blank"
        rel="noopener noreferrer"
        class="flex h-full items-center px-1 text-gray-400 hover:text-gray-200 transition-colors"
        aria-label="Source on GitHub"
      >
        <UIcon
          name="i-simple-icons-github"
          class="w-3.5 h-3.5"
        />
      </a>
    </div>
    <StatsModal v-model:open="statsOpen" />
    <StoryModal v-model:open="storyOpen" />
  </nav>
</template>
