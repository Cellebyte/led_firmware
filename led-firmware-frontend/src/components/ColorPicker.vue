<template>
  <div>
    <div ref="container" class="picker"></div>
    <output class="hex" aria-label="Hex code">{{ hex }}</output>
  </div>
</template>

<script setup lang="ts">
import iro from '@jaames/iro';
import {
  onBeforeUnmount, onMounted, ref, watch,
} from 'vue';
import type { RGB } from '@/types/api';

const maxWidth = 330;

const props = defineProps<{ colours: RGB[], active: number }>();
const emit = defineEmits<{ select: [index: number], change: [index: number, colour: RGB] }>();

const container = ref<HTMLElement | null>(null);
const hex = ref('');
let colorPicker: iro.ColorPicker | null = null;
let resizeObserver: ResizeObserver | null = null;
let dragging = false;

function showColours() {
  // Replacing the colours while one is dragged would make its handle jump back.
  if (!colorPicker || dragging || props.colours.length === 0) return;
  colorPicker.setColors(props.colours.map(({ red, green, blue }) => ({ r: red, g: green, b: blue })), props.active);
  hex.value = colorPicker.color.hexString;
}

onMounted(() => {
  if (!container.value) return;
  colorPicker = iro.ColorPicker(container.value, {
    width: maxWidth,
    padding: 6,
    handleRadius: 18,
    sliderMargin: 20,
    wheelDirection: 'anticlockwise',
    wheelLightness: true,
  });
  showColours();
  colorPicker.on('color:setActive', (color: iro.Color) => {
    hex.value = color.hexString;
    emit('select', color.index);
  });
  colorPicker.on('color:change', (color: iro.Color) => { hex.value = color.hexString; });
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
  max-width: 330px;
  margin: 0 auto;
}

.hex {
  display: block;
  min-height: 1.5em;
  margin-top: 0.75rem;
  font-family: var(--bs-font-monospace);
  text-align: center;
  user-select: all;
}
</style>
