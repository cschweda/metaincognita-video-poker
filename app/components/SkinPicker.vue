<!-- Picks how the machine looks. The choice is remembered; play is the same in every look. -->
<script setup lang="ts">
import { useSkin } from '~/composables/useSkin'
import { SKINS } from '~/utils/skins'

const { skinId, showPanels, setSkin, togglePanels } = useSkin()
let byPointer = false

function onChange(e: Event) {
  const select = e.target as HTMLSelectElement
  setSkin(select.value)
  // A menu that keeps the focus takes the next Space, which should deal
  if (byPointer) select.blur()
  byPointer = false
}
</script>

<template>
  <div class="skin-picker">
    <button
      v-if="skinId !== 'classic'"
      type="button"
      :aria-pressed="showPanels"
      data-test="panels-toggle"
      @click="togglePanels"
    >
      {{ showPanels ? 'Hide' : 'Show' }} panels
    </button>
    <label>
      Look
      <select
        :value="skinId"
        data-test="skin-select"
        @pointerdown="byPointer = true"
        @keydown="byPointer = false"
        @change="onChange"
      >
        <option value="classic">
          Classic
        </option>
        <option
          v-for="s in SKINS"
          :key="s.id"
          :value="s.id"
        >
          {{ s.name }}
        </option>
      </select>
    </label>
  </div>
</template>

<style scoped>
.skin-picker { display: flex; align-items: center; gap: 8px; }
label { display: flex; align-items: center; gap: 6px; font-size: 0.75rem; color: #9ca3af; }
select, button { min-height: 28px; padding: 3px 8px; border: 1px solid #6b7280; border-radius: 6px; background: #111827; color: #e5e7eb; font: 600 12px/1.2 system-ui, sans-serif; cursor: pointer; }
select:focus-visible, button:focus-visible { outline: 2px solid var(--vp-gold-bright); outline-offset: 2px; }
</style>
