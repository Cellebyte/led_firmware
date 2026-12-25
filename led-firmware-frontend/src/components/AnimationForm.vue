<template>
  <div>
    <b-alert :model-value="message !== null && !(message.variant === 'success' && hasChanges)" :variant="message?.variant">{{ message?.text }}</b-alert>
    <b-form v-if="form" @submit.prevent="onSubmit" @reset.prevent="onReset">
      <template v-if="form.palette_selector !== undefined">
        <b-form-group label="Colour palette" class="mb-3">
          <palette-tabs
            :palettes="getAvailablePalettes"
            :colours="getColourPalettes"
            :active="form.palette_selector"
            @select="selectPalette"
          />
        </b-form-group>
        <b-form-group :label="singleColour ? 'Colour' : 'Colours'" class="mb-3">
          <div class="d-flex flex-wrap gap-3 p-1">
            <colour-swatch
              v-for="{ slot, colour } in choices"
              :key="slot"
              :label="`Colour ${slot}`"
              :colour="colour"
              :active="form.colour_selectors?.includes(slot)"
              @click="toggleColour(slot)"
            />
          </div>
          <div class="d-flex flex-wrap gap-2 mt-2">
            <b-form-checkbox
              v-if="form.all_colours !== undefined"
              v-model="form.all_colours"
              button
              button-variant="outline-dark"
              size="sm"
              @update:model-value="on => { if (on && form) form.change_colour = false; }"
            >
              All colours at once: {{ form.all_colours ? 'on' : 'off' }}
            </b-form-checkbox>
            <b-form-checkbox
              v-if="!singleColour && form.change_colour !== undefined"
              v-model="form.change_colour"
              button
              button-variant="outline-dark"
              size="sm"
              @update:model-value="on => { if (on && form?.all_colours) form.all_colours = false; }"
            >
              Cycle through the colours: {{ form.change_colour ? 'on' : 'off' }}
            </b-form-checkbox>
          </div>
        </b-form-group>
      </template>
      <b-form-group v-if="form.duration !== undefined" label="Duration" class="mb-3">
        <div class="d-flex align-items-center gap-2">
          <b-form-input v-model.number="minutes" type="number" min="0" max="1440" step="1" aria-label="Minutes" required />
          <span>min</span>
          <b-form-input v-model.number="seconds" type="number" min="0" max="59" step="1" aria-label="Seconds" required />
          <span>s</span>
        </div>
      </b-form-group>
      <b-form-group v-if="form.speed !== undefined" :label="`Speed: ${form.speed} %`" label-for="speed" class="mb-3">
        <b-form-input id="speed" v-model.number="form.speed" type="range" min="1" max="100" />
      </b-form-group>
      <b-form-group v-if="form.density !== undefined" :label="`Density: ${form.density} %`" label-for="density" class="mb-3">
        <b-form-input id="density" v-model.number="form.density" type="range" min="1" max="100" />
      </b-form-group>
      <b-form-group v-if="form.period !== undefined" label="Period in seconds" label-for="period" class="mb-3">
        <b-form-input id="period" v-model.number="form.period" type="number" min="1" step="1" required />
      </b-form-group>
      <b-form-group v-if="form.length !== undefined" label="Length in LEDs" label-for="length" class="mb-3">
        <b-form-input id="length" v-model.number="form.length" type="number" min="1" step="1" required />
      </b-form-group>
      <b-form-group v-if="form.steps !== undefined" label="LEDs moved per tick" label-for="steps" class="mb-3">
        <b-form-input id="steps" v-model.number="form.steps" type="number" min="1" step="1" required />
      </b-form-group>
      <b-form-group v-if="directions.length > 0" :label="directionLabel" label-for="direction" class="mb-3">
        <b-form-select id="direction" v-model="form.direction" :options="directions" required />
      </b-form-group>
      <b-form-group
        v-if="form.dim_percentage !== undefined"
        label="Brightness change per tick"
        label-for="dim-percentage"
        class="mb-3"
      >
        <b-form-input
          id="dim-percentage"
          v-model.number="form.dim_percentage"
          type="number"
          min="0.001"
          max="1"
          step="0.001"
          required
        />
      </b-form-group>
      <b-button type="submit" variant="primary" class="me-2" :disabled="!canSave">Save</b-button>
      <b-button type="reset" variant="danger" :disabled="!hasChanges">Reset</b-button>
    </b-form>
  </div>
</template>

<script setup lang="ts">
import {
  BAlert, BButton, BForm, BFormCheckbox, BFormGroup, BFormInput, BFormSelect,
} from 'bootstrap-vue-next';
import { computed, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import {
  Animation, AnimationDirection, ParticleEffect, type ColourPalette,
} from '@/types/api';
import type { AnimationOptions } from '@/types/components';
import ColourSwatch from '@/components/ColourSwatch.vue';
import PaletteTabs from '@/components/PaletteTabs.vue';
import { useAnimationsStore } from '@/store/modules/Animations';
import { useColourPalettesStore } from '@/store/modules/ColourPalettes';
import { describeError, useStatusStore } from '@/store/modules/Status';

const props = withDefaults(defineProps<{ animation?: Animation }>(), {
  animation: Animation.Normal,
});

const animations = useAnimationsStore();
const palettes = useColourPalettesStore();
const status = useStatusStore();
const { getAvailablePalettes, getColourPalettes } = storeToRefs(palettes);

const form = ref<AnimationOptions | null>(null);
const saving = ref(false);
const message = ref<{ variant: 'success' | 'warning' | 'danger', text: string } | null>(null);

const saved = computed(() => animations.animationOptions[props.animation] ?? {});
const paletteColours = computed<ColourPalette>(() => getColourPalettes.value[form.value?.palette_selector ?? 0] ?? {});
// A selected colour stays listed after it was removed from the palette, so it can be deselected.
const choices = computed(() => {
  const slots = new Set([...Object.keys(paletteColours.value).map(Number), ...(form.value?.colour_selectors ?? [])]);
  return [...slots].sort((a, b) => a - b).map(slot => ({ slot, colour: paletteColours.value[slot] }));
});
const singleColour = computed(() => props.animation === Animation.Normal);

const minutes = computed({
  get: () => Math.floor((form.value?.duration ?? 0) / 60),
  set: (value) => { if (form.value) form.value.duration = Number(value) * 60 + seconds.value; },
});
const seconds = computed({
  get: () => (form.value?.duration ?? 0) % 60,
  set: (value) => { if (form.value) form.value.duration = minutes.value * 60 + Number(value); },
});

const directionLabel = computed(() => (saved.value.effect ? 'Ground' : 'Direction of travel'));
const directions = computed(() => {
  if (form.value?.direction === undefined || saved.value.effect === ParticleEffect.Sparkler) return [];
  if (!saved.value.effect) return [AnimationDirection.Up, AnimationDirection.Down];
  return [
    { value: AnimationDirection.Up, text: 'at the first LED' },
    { value: AnimationDirection.Down, text: 'at the last LED' },
  ];
});

const isEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// The effect is changed by its own buttons.
const readOnly = ['current_colour', 'effect', 'remaining'];
// The firmware rejects updates which do not change anything, so only the changes are sent.
const changes = computed(() => Object.fromEntries(
  Object.entries(form.value ?? {}).filter(([key, value]) => !readOnly.includes(key) && !isEqual(value, saved.value[key as keyof AnimationOptions])),
) as AnimationOptions);
const hasChanges = computed(() => Object.keys(changes.value).length > 0);
const canSave = computed(() => (
  hasChanges.value && !saving.value && form.value?.colour_selectors?.length !== 0 && form.value?.duration !== 0
));

function resetForm() {
  form.value = JSON.parse(JSON.stringify(saved.value));
}

async function load(animation: Animation) {
  form.value = null;
  message.value = null;
  const loaded = await status.run(() => animations.FETCH_ANIMATION_OPTIONS(animation));
  if (loaded && animation === props.animation) resetForm();
}

function toggleColour(slot: number) {
  if (!form.value) return;
  const selected = form.value.colour_selectors ?? [];
  if (singleColour.value) {
    form.value.colour_selectors = [slot];
  } else if (!selected.includes(slot)) {
    form.value.colour_selectors = [...selected, slot];
  } else if (selected.length > 1) {
    // The device needs at least one colour, so the last one stays selected.
    form.value.colour_selectors = selected.filter(other => other !== slot);
  }
}

function selectPalette(id: number) {
  if (!form.value) return;
  form.value.palette_selector = id;
  const slots = Object.keys(paletteColours.value).map(Number);
  const available = (form.value.colour_selectors ?? []).filter(slot => slots.includes(slot));
  form.value.colour_selectors = available.length > 0 ? available : slots.slice(0, 1);
}

async function onSubmit() {
  const { animation } = props;
  const sent = changes.value;
  saving.value = true;
  message.value = null;
  try {
    await animations.UPDATE_ANIMATION_OPTIONS({ animation, animationOptions: sent });
    if (animation !== props.animation) return;
    const ignored = Object.entries(sent)
      .filter(([key, value]) => !isEqual(value, saved.value[key as keyof AnimationOptions]))
      .map(([key]) => key);
    resetForm();
    message.value = ignored.length > 0
      ? { variant: 'warning', text: `The device did not apply: ${ignored.join(', ')}` }
      : { variant: 'success', text: 'Saved.' };
  } catch (error) {
    if (animation === props.animation) message.value = { variant: 'danger', text: describeError(error) };
  } finally {
    saving.value = false;
  }
}

function onReset() {
  message.value = null;
  resetForm();
}

watch(() => props.animation, load, { immediate: true });
</script>
