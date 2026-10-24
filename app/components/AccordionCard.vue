<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'

defineProps<{ title: string; open?: boolean; hint?: string; tourId?: string }>()
const emit = defineEmits<{ (e: 'toggle', open: boolean): void }>()

function onToggle(e: Event) {
  emit('toggle', (e.target as HTMLDetailsElement).open)
}
</script>

<template>
  <details :data-tour="tourId" class="group screen-line-b" :open="open" @toggle="onToggle">
    <summary class="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 transition-colors hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
      <span class="min-w-0">
        <span class="block font-semibold tracking-tight">{{ title }}</span>
        <span v-if="hint" class="block text-sm text-muted-foreground">{{ hint }}</span>
      </span>
      <ChevronDown class="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
    </summary>
    <div class="space-y-3 px-4 pb-5 pt-1"><slot /></div>
  </details>
</template>
