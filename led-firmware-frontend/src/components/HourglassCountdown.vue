<template>
  <div class="text-center mb-3">
    <div class="display-4" role="timer">{{ text }}</div>
    <p v-if="remaining === 0">The time is up.</p>
    <b-button size="sm" variant="outline-dark" @click="restart">Start again</b-button>
  </div>
</template>

<script setup lang="ts">
import { BButton } from 'bootstrap-vue-next';
import {
  computed, onBeforeUnmount, ref, watch,
} from 'vue';
import { useAnimationsStore } from '@/store/modules/Animations';
import { useStatusStore } from '@/store/modules/Status';
import { Animation } from '@/types/api';

const refreshInterval = 10000;

const animations = useAnimationsStore();
const status = useStatusStore();
const now = ref(performance.now());
const end = ref<number | null>(null);

// The device sends the time left, in between it is counted down here.
watch(() => animations.animationOptions[Animation.Hourglass], (options) => {
  now.value = performance.now();
  end.value = options?.remaining === undefined ? null : now.value + options.remaining * 1000;
}, { immediate: true });

const remaining = computed(() => (end.value === null ? null : Math.max(0, Math.ceil((end.value - now.value) / 1000))));
const text = computed(() => {
  if (remaining.value === null) return '–:––';
  const hours = Math.floor(remaining.value / 3600);
  const parts = [Math.floor(remaining.value / 60) % 60, remaining.value % 60];
  if (hours > 0) parts.unshift(hours);
  return parts.map((part, index) => (index === 0 ? String(part) : String(part).padStart(2, '0'))).join(':');
});

function restart() {
  return status.run(async () => {
    await animations.CHANGE_ANIMATION(Animation.Hourglass);
    await animations.FETCH_ANIMATION_OPTIONS(Animation.Hourglass);
  });
}

const clock = setInterval(() => { now.value = performance.now(); }, 250);
// Another browser may have started it over. The countdown continues if the device does not answer.
const refresh = setInterval(() => {
  animations.FETCH_ANIMATION_OPTIONS(Animation.Hourglass).catch(() => {});
}, refreshInterval);
onBeforeUnmount(() => {
  clearInterval(clock);
  clearInterval(refresh);
});
</script>
