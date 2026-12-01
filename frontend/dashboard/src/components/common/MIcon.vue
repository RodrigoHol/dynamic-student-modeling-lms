<script setup lang="ts">
withDefaults(
  defineProps<{
    name: string;
    size?: number;
    filled?: boolean;
  }>(),
  {
    size: 20,
    filled: false,
  },
);
</script>

<template>
  <span
    class="material-symbols-rounded m-icon"
    aria-hidden="true"
    :style="{
      fontSize: `${size}px`,
      fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' 500, 'GRAD' 0, 'opsz' 24`,
    }"
  >
    {{ name }}
  </span>
</template>
