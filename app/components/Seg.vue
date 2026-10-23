<script setup lang="ts">
defineProps<{ modelValue: string; options: Array<{ value: string; label: string }>; label?: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()
</script>

<template>
  <div class="grid auto-cols-fr grid-flow-col gap-0.5 rounded-lg border bg-muted/60 p-0.5" role="tablist" :aria-label="label">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      role="tab"
      :aria-selected="modelValue === o.value"
      class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
      :class="modelValue === o.value ? 'bg-background text-foreground shadow-xs ring-1 ring-border' : 'text-muted-foreground hover:text-foreground'"
      @click="emit('update:modelValue', o.value)"
    >
      {{ o.label }}
    </button>
  </div>
</template>
