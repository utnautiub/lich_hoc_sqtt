<script setup lang="ts">
import { computed, useAttrs } from 'vue'
import type { ClassValue } from 'clsx'
import { cn } from '../lib/utils'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const passthrough = computed(() => Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== 'class')))
const classes = computed(() => cn('text-sm font-medium leading-none text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70', attrs.class as ClassValue))
</script>

<template>
  <label v-bind="passthrough" :class="classes"><slot /></label>
</template>
