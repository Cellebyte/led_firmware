<template>
  <div class="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Effect">
    <b-button
      v-for="{ value, name, icon } in effects"
      :key="value"
      variant="outline-dark"
      :pressed="value === current"
      @click="select(value)"
    >
      <fai :icon="icon" /> {{ name }}
    </b-button>
  </div>
</template>

<script setup lang="ts">
import { BButton } from 'bootstrap-vue-next';
import { computed } from 'vue';
import { useAnimationsStore } from '@/store/modules/Animations';
import { useStatusStore } from '@/store/modules/Status';
import { Animation, ParticleEffect } from '@/types/api';

const animations = useAnimationsStore();
const status = useStatusStore();

const effects = [
  { value: ParticleEffect.Fireworks, name: 'Fireworks', icon: 'burst' },
  { value: ParticleEffect.Dripdrop, name: 'DripDrop', icon: 'droplet' },
  { value: ParticleEffect.Sparkler, name: 'Sparkler', icon: 'wand-magic-sparkles' },
  { value: ParticleEffect.Pinball, name: 'Pinball', icon: 'bowling-ball' },
];
const current = computed(() => animations.animationOptions[Animation.Particles]?.effect);

function select(effect: ParticleEffect) {
  if (effect === current.value) return;
  status.run(() => animations.UPDATE_ANIMATION_OPTIONS({
    animation: Animation.Particles, animationOptions: { effect },
  }));
}
</script>
