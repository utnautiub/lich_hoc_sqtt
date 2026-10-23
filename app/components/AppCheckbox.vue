<script setup lang="ts">
import { Check } from '@lucide/vue'

const props = withDefaults(defineProps<{
  modelValue: boolean
  disabled?: boolean
  ariaLabel?: string
}>(), { disabled: false })
const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>()

function onChange(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).checked)
}
</script>

<template>
  <label class="app-checkbox-root inline-flex min-w-0 cursor-pointer select-none items-start gap-2.5" :class="disabled ? 'cursor-not-allowed opacity-55' : ''">
    <input
      type="checkbox"
      class="peer sr-only"
      :checked="modelValue"
      :disabled="disabled"
      :aria-label="ariaLabel"
      @change="onChange"
    />
    <span aria-hidden="true" class="app-checkbox-mark mt-0.5 flex size-[1.125rem] shrink-0 items-center justify-center rounded-[4px] border border-input bg-background text-background shadow-sm transition-colors peer-checked:border-foreground peer-checked:bg-foreground peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background peer-disabled:opacity-50">
      <Check v-if="modelValue" class="size-3.5" :stroke-width="3" />
    </span>
    <span class="min-w-0 text-sm leading-snug"><slot /></span>
  </label>
</template>
