<template>
  <b-container tag="main" class="py-4">
    <h1 class="h3 text-center mb-4">LED Control</h1>
    <b-alert :model-value="status.error !== null" variant="danger" class="sticky-top">
      <div class="d-flex justify-content-between align-items-center gap-3">
        <span>{{ status.error }}</span>
        <b-button size="sm" variant="outline-danger" :disabled="loading" @click="load">Reload</b-button>
      </div>
    </b-alert>
    <p v-if="loading" role="status" class="text-center">Loading from the device…</p>

    <animation-selector :animation="current" @select="selectAnimation" />

    <b-row class="g-4 mt-1 justify-content-center">
      <b-col lg="6">
        <section class="card card-body h-100">
          <h2 class="h5 mb-3">Colours</h2>
          <palette-editor :used-palette="usedPalette" />
        </section>
      </b-col>
      <b-col v-if="current" lg="6">
        <section class="card card-body h-100">
          <h2 class="h5 mb-3">Animation: <span class="text-capitalize">{{ current }}</span></h2>
          <p v-if="current === Animation.Off">The LEDs are switched off.</p>
          <p v-else-if="current === Animation.Manual">The LEDs are set individually through the API.</p>
          <template v-else>
            <hourglass-countdown v-if="current === Animation.Hourglass" />
            <particle-effects v-if="current === Animation.Particles" />
            <animation-form :animation="current" />
          </template>
        </section>
      </b-col>
    </b-row>
  </b-container>
</template>

<script setup lang="ts">
import {
  BAlert, BButton, BCol, BContainer, BRow,
} from 'bootstrap-vue-next';
import { computed, onMounted, ref } from 'vue';
import AnimationForm from '@/components/AnimationForm.vue';
import AnimationSelector from '@/components/AnimationSelector.vue';
import HourglassCountdown from '@/components/HourglassCountdown.vue';
import PaletteEditor from '@/components/PaletteEditor.vue';
import ParticleEffects from '@/components/ParticleEffects.vue';
import { useAnimationsStore } from '@/store/modules/Animations';
import { useColourPalettesStore } from '@/store/modules/ColourPalettes';
import { useStatusStore } from '@/store/modules/Status';
import { Animation } from '@/types/api';

const animations = useAnimationsStore();
const palettes = useColourPalettesStore();
const status = useStatusStore();
const loading = ref(false);

const current = computed(() => animations.currentAnimation);
const usedPalette = computed(() => (
  current.value ? animations.animationOptions[current.value]?.palette_selector : undefined
));

async function load() {
  loading.value = true;
  await status.run(async () => {
    await animations.FETCH_ANIMATION();
    await palettes.FETCH_ALL_PALETTES();
  });
  loading.value = false;
}

function selectAnimation(animation: Animation) {
  // Selecting the hourglass again would start it over, the countdown has a button for that.
  if (animation === Animation.Hourglass && animation === current.value) return undefined;
  return status.run(() => animations.CHANGE_ANIMATION(animation));
}

onMounted(load);
</script>
