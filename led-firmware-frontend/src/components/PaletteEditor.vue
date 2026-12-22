<template>
  <div>
    <palette-tabs
      :palettes="store.availablePalettes"
      :colours="store.colourPalettes"
      :active="store.activePalette"
      :used="usedPalette"
      class="mb-4"
      @select="selectPalette"
    />
    <p v-if="loaded && slots.length === 0" class="text-center">This palette is empty. Add a colour to start.</p>
    <color-picker
      v-show="!loaded || slots.length > 0"
      ref="picker"
      :colours="colours"
      :active="Math.max(slots.indexOf(selected ?? 0), 0)"
      @select="index => { requested = slots[index]; }"
      @change="changeColour"
    />
    <colour-swatches
      v-if="loaded"
      :palette="palette"
      :slots="store.availableSlots"
      :selected="selected"
      class="mt-4"
      @select="slot => { requested = slot; }"
      @add="addColour"
      @remove="removeColour"
    />
  </div>
</template>

<script setup lang="ts">
import iro from '@jaames/iro';
import { computed, ref } from 'vue';
import type { RGB } from '@/types/api';
import ColorPicker from '@/components/ColorPicker.vue';
import ColourSwatches from '@/components/ColourSwatches.vue';
import PaletteTabs from '@/components/PaletteTabs.vue';
import { useColourPalettesStore } from '@/store/modules/ColourPalettes';
import { useStatusStore } from '@/store/modules/Status';

defineProps<{ usedPalette?: number }>();

const store = useColourPalettesStore();
const status = useStatusStore();

const picker = ref<InstanceType<typeof ColorPicker> | null>(null);
const requested = ref<number>();

const loaded = computed(() => store.colourPalettes[store.activePalette] !== undefined);
const palette = computed(() => store.colourPalettes[store.activePalette] ?? {});
const slots = computed(() => Object.keys(palette.value).map(Number));
const colours = computed(() => Object.values(palette.value));
// Falls back to a neighbour once the requested colour is removed.
const selected = computed(() => {
  const wanted = requested.value ?? 0;
  return slots.value.includes(wanted)
    ? wanted
    : slots.value.filter(slot => slot < wanted).pop() ?? slots.value[0];
});

function selectPalette(id: number) {
  requested.value = undefined;
  store.activePalette = id;
  return status.run(() => store.FETCH_PALETTE_COLOURS(id));
}

async function changeColour(index: number, formData: RGB) {
  const colourID = slots.value[index];
  const saved = colourID !== undefined && await status.run(
    () => store.POST_PALETTE_COLOUR({ paletteID: store.activePalette, colourID, formData }),
  );
  if (!saved) picker.value?.reset();
}

function addColour() {
  // Hues which are far apart, so a new colour does not hide another handle.
  const { r, g, b } = new iro.Color({ h: (slots.value.length * 137) % 360, s: 100, v: 100 }).rgb;
  return status.run(async () => {
    const slot = await store.ADD_PALETTE_COLOUR({
      paletteID: store.activePalette,
      formData: { red: r, green: g, blue: b },
    });
    if (slot !== null) requested.value = slot;
  });
}

function removeColour() {
  const colourID = selected.value;
  if (colourID === undefined) return;
  status.run(() => store.DELETE_PALETTE_COLOUR({ paletteID: store.activePalette, colourID }));
}
</script>
