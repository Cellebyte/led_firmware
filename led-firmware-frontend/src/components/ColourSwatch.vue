<template>
  <button
    type="button"
    class="swatch"
    :class="{ active, empty: !colour }"
    :aria-label="label"
    :aria-pressed="active"
    :style="{ backgroundColor: colour && `rgb(${colour.red}, ${colour.green}, ${colour.blue})` }"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
import type { RGB } from '@/types/api';

// Without the default Vue turns a missing boolean into false, but only selectable swatches have a state.
withDefaults(defineProps<{ label: string, colour?: RGB, active?: boolean }>(), { active: undefined });
</script>

<style scoped>
.swatch {
  width: 2.75rem;
  height: 2.75rem;
  color: inherit;
  background: #ffffff;
  border: 1px solid #6c757d;
  border-radius: 0.5rem;
}

.swatch.empty {
  border-style: dashed;
}

.swatch.active {
  outline: 3px solid var(--bs-primary);
  outline-offset: 2px;
}

.swatch:focus-visible {
  outline: 3px solid #2c3e50;
  outline-offset: 2px;
}
</style>
