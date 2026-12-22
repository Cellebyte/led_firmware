<template>
  <div class="animations" role="group" aria-label="Animation">
    <button
      v-for="{ value, name, on, off, icon } in choices"
      :key="value"
      type="button"
      class="animation"
      :class="{ active: value === animation }"
      :aria-pressed="value === animation"
      @click="emit('select', value)"
    >
      <img v-if="on" :src="value === animation ? on : off" alt="" />
      <fai v-else-if="icon" :icon="icon" class="icon" />
      <span>{{ name }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { Animation } from '@/types/api';
import normalOn from '@/assets/Normal_on_small.png';
import normalOff from '@/assets/Normal_off_small.png';
import snakeOn from '@/assets/Snake_on_small.png';
import snakeOff from '@/assets/Snake_off_small.png';
import breathOn from '@/assets/Breath_on_small.png';
import breathOff from '@/assets/Breath_off_small.png';
import rainbowOn from '@/assets/Rainbow_on_small.png';
import rainbowOff from '@/assets/Rainbow_off_small.png';

defineProps<{ animation: Animation | null }>();
const emit = defineEmits<{ select: [animation: Animation] }>();

const choices: { value: Animation, name: string, on?: string, off?: string, icon?: string }[] = [
  { value: Animation.Normal, name: 'Normal', on: normalOn, off: normalOff },
  { value: Animation.Snake, name: 'Snake', on: snakeOn, off: snakeOff },
  { value: Animation.Breath, name: 'Breath', on: breathOn, off: breathOff },
  { value: Animation.Rainbow, name: 'Rainbow', on: rainbowOn, off: rainbowOff },
  { value: Animation.Hourglass, name: 'Hourglass', icon: 'hourglass-half' },
  { value: Animation.Fireworks, name: 'Fireworks', icon: 'burst' },
  { value: Animation.Dripdrop, name: 'DripDrop', icon: 'droplet' },
  { value: Animation.Sparkler, name: 'Sparkler', icon: 'wand-magic-sparkles' },
  { value: Animation.Pinball, name: 'Pinball', icon: 'bowling-ball' },
  { value: Animation.Off, name: 'Off', icon: 'power-off' },
];
</script>

<style scoped>
.animations {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.5rem;
  max-width: 36rem;
  margin: 0 auto;
}

.animation {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.5rem 0.125rem;
  font-size: 0.875rem;
  color: inherit;
  background: #ffffff;
  border: 2px solid #dee2e6;
  border-radius: 0.75rem;
}

.animation:hover {
  border-color: #adb5bd;
}

.animation.active {
  font-weight: bold;
  background: #fff1eb;
  border-color: var(--bs-primary);
}

.animation:focus-visible {
  outline: 3px solid #2c3e50;
  outline-offset: 2px;
}

img, .icon {
  width: 42px;
  height: 42px;
  object-fit: contain;
}

.icon {
  box-sizing: border-box;
  padding: 6px;
}

@media (max-width: 374px) {
  .animations {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.25rem;
  }

  .animation {
    font-size: 0.75rem;
  }
}
</style>
