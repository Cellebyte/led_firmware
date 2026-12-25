<template>
  <div>
    <div ref="container" class="picker"></div>
    <input
      v-model="hex"
      class="hex form-control"
      type="text"
      aria-label="Hex code"
      :aria-invalid="invalidHex"
      :aria-describedby="invalidHex ? 'hex-error' : undefined"
      :disabled="colours.length === 0"
      spellcheck="false"
      @input="invalidHex = false"
      @change="commitHex"
      @keydown.enter.prevent="commitHex"
    >
    <p v-if="invalidHex" id="hex-error" class="text-danger text-center mb-0" role="alert">
      Enter a 3- or 6-digit hex colour, for example #ff5a17.
    </p>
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
const invalidHex = ref(false);
let colorPicker: iro.ColorPicker | null = null;
let resizeObserver: ResizeObserver | null = null;
let dragging = false;

function showColours() {
  // Replacing the colours while one is dragged would make its handle jump back.
  if (!colorPicker || dragging || props.colours.length === 0) return;
  colorPicker.setColors(props.colours.map(({ red, green, blue }) => ({ r: red, g: green, b: blue })), props.active);
  hex.value = colorPicker.color.hexString;
  invalidHex.value = false;
}

function commitHex() {
  if (!colorPicker || props.colours.length === 0) return;
  const value = hex.value.trim();
  if (!/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) {
    invalidHex.value = true;
    return;
  }
  const color = colorPicker.color;
  const previous = color.hexString;
  color.hexString = value.startsWith('#') ? value : `#${value}`;
  hex.value = color.hexString;
  invalidHex.value = false;
  if (color.hexString !== previous) {
    emit('change', color.index, { red: color.red, green: color.green, blue: color.blue });
  }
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
    invalidHex.value = false;
    emit('select', color.index);
  });
  colorPicker.on('color:change', (color: iro.Color) => {
    hex.value = color.hexString;
    invalidHex.value = false;
  });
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
  max-width: 10rem;
  margin: 0.75rem auto 0;
  font-family: var(--bs-font-monospace);
  text-align: center;
  user-select: all;
}
</style>
