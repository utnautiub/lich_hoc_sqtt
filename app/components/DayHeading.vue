<script setup lang="ts">
import { formatVN, type DaySummary } from '~/utils/schedule-core'

defineProps<{ summary: DaySummary }>()
</script>

<template>
  <div class="flex items-center justify-between gap-3 border-t px-4 py-3">
    <div class="min-w-0">
      <h3 class="font-semibold tracking-tight">{{ summary.weekday }}, {{ formatVN(summary.date) }}</h3>
      <p v-if="summary.week" class="mono text-xs text-muted-foreground">{{ summary.week }}</p>
    </div>
    <slot />
  </div>
</template>
