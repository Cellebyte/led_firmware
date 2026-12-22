<template>
  <div ref="container" class="picker"></div>
</template>

<script setup lang="ts">
import iro from '@jaames/iro';
import {
  onBeforeUnmount, onMounted, ref, watch,
} from 'vue';
import type { RGB } from '@/types/api';

const maxWidth = 360;

const props = defineProps<{ colours: RGB[], active: number }>();
const emit = defineEmits<{ select: [index: number], change: [index: number, colour: RGB] }>();

const container = ref<HTMLElement | null>(null);
let colorPicker: iro.ColorPicker | null = null;
let resizeObserver: ResizeObserver | null = null;
let dragging = false;

function showColours() {
  // Replacing the colours while one is dragged would make its handle jump back.
  if (!colorPicker || dragging || props.colours.length === 0) return;
  colorPicker.setColors(props.colours.map(({ red, green, blue }) => ({ r: red, g: green, b: blue })), props.active);
}

onMounted(() => {
  if (!container.value) return;
  colorPicker = iro.ColorPicker(container.value, {
    width: maxWidth,
    padding: 6,
    handleRadius: 20,
    sliderMargin: 24,
    wheelDirection: 'anticlockwise',
    wheelLightness: true,
  });
  showColours();
  colorPicker.on('color:setActive', (color: iro.Color) => emit('select', color.index));
  colorPicker.on('input:start', () => { dragging = true; });
  colorPicker.on('input:end', (color: iro.Color) => {
    dragging = false;
    emit('change', color.index, { red: color.red, green: color.green, blue: color.blue });
  });

  resizeObserver = new ResizeObserver(([entry]) => {
    if (entry.contentRect.width > 0) colorPicker?.resize(Math.min(maxWidth, entry.contentRect.width));
  });
  resizeObserver.observe(container.value);
});

onBeforeUnmount(() => resizeObserver?.disconnect());

watch(() => props.colours, showColours, { deep: true });
watch(() => props.active, (active) => {
  if (colorPicker && active < colorPicker.colors.length && colorPicker.color.index !== active) {
    colorPicker.setActiveColor(active);
  }
});

defineExpose({ reset: showColours });
</script>

<style scoped>
.picker {
  width: 100%;
  max-width: 360px;
  margin: 0 auto;
}
</style>
