<template>
  <div>
    <b-alert :model-value="message !== null" :variant="message?.variant">{{ message?.text }}</b-alert>
    <b-form v-if="form" @submit.prevent="onSubmit" @reset.prevent="onReset">
      <template v-if="form.palette_selector !== undefined">
        <b-form-group label="Colour palette" label-for="palette" class="mb-3">
          <b-form-select
            id="palette"
            v-model="form.palette_selector"
            :options="getAvailablePalettes"
            required
            @update:model-value="onPaletteChange"
          />
        </b-form-group>
        <b-form-group :label="singleColour ? 'Colour' : 'Colours'" class="mb-3">
          <b-form-radio-group v-if="singleColour" v-model="selectedColour" name="colour">
            <b-form-radio v-for="{ slot, colour } in choices" :key="slot" :value="slot" :aria-label="`Colour ${slot}`">
              <colour-box :colour="colour" />
            </b-form-radio>
          </b-form-radio-group>
          <b-form-checkbox-group v-else v-model="form.colour_selectors" name="colours">
            <b-form-checkbox v-for="{ slot, colour } in choices" :key="slot" :value="slot" :aria-label="`Colour ${slot}`">
              <colour-box :colour="colour" />
            </b-form-checkbox>
          </b-form-checkbox-group>
        </b-form-group>
      </template>
      <b-form-group v-if="form.period !== undefined" label="Period in seconds" label-for="period" class="mb-3">
        <b-form-input id="period" v-model.number="form.period" type="number" min="1" step="1" required />
      </b-form-group>
      <b-form-group v-if="form.length !== undefined" label="Length in LEDs" label-for="length" class="mb-3">
        <b-form-input id="length" v-model.number="form.length" type="number" min="1" step="1" required />
      </b-form-group>
      <b-form-group v-if="form.steps !== undefined" label="LEDs moved per tick" label-for="steps" class="mb-3">
        <b-form-input id="steps" v-model.number="form.steps" type="number" min="1" step="1" required />
      </b-form-group>
      <b-form-group v-if="form.direction !== undefined" label="Direction of travel" label-for="direction" class="mb-3">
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
      <b-form-checkbox v-if="form.change_colour !== undefined" v-model="form.change_colour" class="mb-3 text-start">
        Cycle through the colours
      </b-form-checkbox>
      <b-button type="submit" variant="primary" class="me-2" :disabled="!canSave">Save</b-button>
      <b-button type="reset" variant="danger" :disabled="!hasChanges">Reset</b-button>
    </b-form>
  </div>
</template>

<script setup lang="ts">
import {
  BAlert, BButton, BForm, BFormCheckbox, BFormCheckboxGroup, BFormGroup, BFormInput, BFormRadio,
  BFormRadioGroup, BFormSelect,
} from 'bootstrap-vue-next';
import { computed, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { Animation, AnimationDirection, type ColourPalette } from '@/types/api';
import type { AnimationOptions } from '@/types/components';
import ColourBox from '@/components/ColourBox.vue';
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

const directions = [AnimationDirection.Up, AnimationDirection.Down];

const saved = computed(() => (animations.animationOptions[props.animation] ?? {}) as AnimationOptions);
const paletteColours = computed<ColourPalette>(() => getColourPalettes.value[form.value?.palette_selector ?? 0] ?? {});
// A selected colour stays listed after it was removed from the palette, so it can be deselected.
const choices = computed(() => {
  const slots = new Set([...Object.keys(paletteColours.value).map(Number), ...(form.value?.colour_selectors ?? [])]);
  return [...slots].sort((a, b) => a - b).map(slot => ({ slot, colour: paletteColours.value[slot] }));
});
const singleColour = computed(() => props.animation === Animation.Normal);
const selectedColour = computed({
  get: () => form.value?.colour_selectors?.[0],
  set: (slot) => {
    if (form.value && slot !== undefined) form.value.colour_selectors = [slot];
  },
});

const isEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// The firmware rejects updates which do not change anything, so only the changes are sent.
const changes = computed(() => Object.fromEntries(
  Object.entries(form.value ?? {}).filter(([key, value]) => !isEqual(value, saved.value[key as keyof AnimationOptions])),
) as AnimationOptions);
const hasChanges = computed(() => Object.keys(changes.value).length > 0);
const canSave = computed(() => hasChanges.value && !saving.value && form.value?.colour_selectors?.length !== 0);

function resetForm() {
  form.value = JSON.parse(JSON.stringify(saved.value));
}

async function load(animation: Animation) {
  form.value = null;
  message.value = null;
  const loaded = await status.run(() => animations.FETCH_ANIMATION_OPTIONS(animation));
  if (loaded && animation === props.animation) resetForm();
}

function onPaletteChange() {
  if (!form.value) return;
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
