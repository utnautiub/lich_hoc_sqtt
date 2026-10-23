<script setup lang="ts">
/** Nhãn nhỏ dạng mono, có thể kèm chấm màu (loại tiết). */
defineProps<{ dot?: string }>()
</script>

<template>
  <span class="mono inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-xs leading-none text-foreground/80">
    <i v-if="dot" class="size-1.5 shrink-0 rounded-full" :class="dot" />
    <slot />
  </span>
</template>
