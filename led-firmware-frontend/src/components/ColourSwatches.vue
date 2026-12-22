<template>
  <div>
    <div class="swatches" role="group" aria-label="Colours">
      <button
        v-for="(colour, slot) in palette"
        :key="slot"
        type="button"
        class="swatch"
        :class="{ active: Number(slot) === selected }"
        :aria-label="`Colour ${slot}`"
        :aria-pressed="Number(slot) === selected"
        :style="{ backgroundColor: `rgb(${colour.red}, ${colour.green}, ${colour.blue})` }"
        @click="emit('select', Number(slot))"
      ></button>
      <button v-if="amount < slots" type="button" class="swatch add" aria-label="Add a colour" @click="emit('add')">
        <fai icon="plus" />
      </button>
    </div>
    <div class="d-flex justify-content-between align-items-center mt-3">
      <span>{{ amount }} of {{ slots }} colours</span>
      <b-button
        variant="outline-danger"
        size="sm"
        :disabled="selected === undefined || amount <= 1"
        @click="emit('remove')"
      >
        <fai icon="trash" /> Remove selected
      </b-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { BButton } from 'bootstrap-vue-next';
import { computed } from 'vue';
import type { ColourPalette } from '@/types/api';

const props = defineProps<{ palette: ColourPalette, slots: number, selected?: number }>();
const emit = defineEmits<{ select: [slot: number], add: [], remove: [] }>();

const amount = computed(() => Object.keys(props.palette).length);
</script>

<style scoped>
.swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 0.625rem;
  justify-content: center;
}

.swatch {
  width: 2.75rem;
  height: 2.75rem;
  color: inherit;
  border: 1px solid #6c757d;
  border-radius: 0.5rem;
}

.swatch.active {
  outline: 3px solid var(--bs-primary);
  outline-offset: 2px;
}

.swatch:focus-visible {
  outline: 3px solid #2c3e50;
  outline-offset: 2px;
}

.add {
  background: #ffffff;
  border-style: dashed;
}
</style>
