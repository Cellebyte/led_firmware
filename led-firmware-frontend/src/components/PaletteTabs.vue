<template>
  <div class="tabs" role="group" aria-label="Colour palette">
    <button
      v-for="id in palettes"
      :key="id"
      type="button"
      class="tab"
      :class="{ active: id === active }"
      :aria-pressed="id === active"
      @click="emit('select', id)"
    >
      <span>Palette {{ id }}</span>
      <span class="preview" aria-hidden="true">
        <span v-for="(colour, slot) in colours[id]" :key="slot" :style="{ backgroundColor: css(colour) }"></span>
      </span>
      <small v-if="id === used">in use</small>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { RGB } from '@/types/api';
import type { ColourPaletteDict } from '@/types/store';

defineProps<{ palettes: number[], colours: ColourPaletteDict, active: number, used?: number }>();
const emit = defineEmits<{ select: [id: number] }>();

const css = ({ red, green, blue }: RGB) => `rgb(${red}, ${green}, ${blue})`;
</script>

<style scoped>
.tabs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(4.25rem, 1fr));
  gap: 0.5rem;
}

.tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.5rem 0.25rem;
  font-size: 0.875rem;
  color: inherit;
  background: #ffffff;
  border: 2px solid #dee2e6;
  border-radius: 0.5rem;
}

.tab.active {
  font-weight: bold;
  background: #fff1eb;
  border-color: var(--bs-primary);
}

.tab:focus-visible {
  outline: 3px solid #2c3e50;
  outline-offset: 2px;
}

.preview {
  display: flex;
  width: 85%;
  height: 0.75rem;
  overflow: hidden;
  border: 1px solid #6c757d;
  border-radius: 0.25rem;
}

.preview span {
  flex: 1;
}

small {
  font-weight: normal;
}
</style>
