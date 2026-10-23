<script setup lang="ts">
import { computed, useAttrs } from 'vue'
import type { ClassValue } from 'clsx'
import { cn } from '../lib/utils'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const wrapperAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== 'class')))
const tableClass = computed(() => cn('w-full caption-bottom text-sm', attrs.class as ClassValue))
</script>

<template>
  <div v-bind="wrapperAttrs" class="relative w-full overflow-auto">
    <table :class="tableClass"><slot /></table>
  </div>
</template>
