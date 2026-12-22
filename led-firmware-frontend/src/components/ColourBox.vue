<template>
  <span class="box" :class="{ empty: !colour }" :style="{ backgroundColor }"></span>
</template>
<script setup lang="ts">
import { computed } from 'vue';
import type { RGB } from '@/types/api';

const props = defineProps<{ colour?: RGB }>();

const backgroundColor = computed(() => (
  props.colour && `rgb(${props.colour.red}, ${props.colour.green}, ${props.colour.blue})`
));
</script>
<style scoped>
.box {
  display: inline-block;
  width: 1.5rem;
  height: 1.5rem;
  vertical-align: middle;
  border: 1px solid #6c757d;
  border-radius: 0.375rem;
}

.empty {
  border-style: dashed;
}
</style>
