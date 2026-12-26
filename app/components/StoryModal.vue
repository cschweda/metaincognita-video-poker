<!-- Where this game comes from, and how video poker got here. -->
<script setup lang="ts">
import { computed, watch } from 'vue'
import { GAME_STORIES, TIMELINE } from '~/utils/machineStory'

const open = defineModel<boolean>('open', { default: false })
const trophies = useTrophyStore()
watch(open, (now) => {
  if (now) trophies.earn('story')
})
const game = useGameStore()
const story = computed(() => GAME_STORIES[game.payTable.variant])
</script>

<template>
  <UModal
    v-model:open="open"
    :title="`The story of ${game.payTable.variant}`"
    description="What sets this game apart, and how video poker got here."
    close-icon="i-lucide-x"
  >
    <template #body>
      <div
        class="space-y-5 text-sm leading-relaxed text-gray-200"
        data-test="story"
      >
        <template v-if="story">
          <section>
            <h3 class="font-bold text-amber-400">
              The idea
            </h3>
            <p>{{ story.idea }}</p>
          </section>
          <section>
            <h3 class="font-bold text-amber-400">
              The trade
            </h3>
            <p>{{ story.trade }}</p>
          </section>
        </template>
        <section class="border-t border-gray-800 pt-4">
          <h3 class="mb-3 font-bold text-amber-400">
            Video poker, from the beginning
          </h3>
          <ol class="space-y-3">
            <li
              v-for="e in TIMELINE"
              :key="e.title"
              class="border-l-4 border-gray-700 px-3"
            >
              <p class="font-bold text-white">
                <span class="text-amber-300">{{ e.when }}</span> · {{ e.title }}
              </p>
              <p>{{ e.text }}</p>
            </li>
          </ol>
        </section>
      </div>
    </template>
  </UModal>
</template>
