<template>
  <div>
    <div class="swatches" role="group" aria-label="Colours">
      <colour-swatch
        v-for="(colour, slot) in palette"
        :key="slot"
        :label="`Colour ${slot}`"
        :colour="colour"
        :active="Number(slot) === selected"
        @click="emit('select', Number(slot))"
      />
      <colour-swatch v-if="amount < slots" label="Add a colour" class="add" @click="emit('add')">
        <fai icon="plus" />
      </colour-swatch>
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
import ColourSwatch from '@/components/ColourSwatch.vue';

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
</style>
